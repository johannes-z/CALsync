import { type Static, type TSchema, Type as T } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import {
  type CalendarEvent,
  type Connection,
  type EventCopy,
  SyncError,
} from "./event.ts";

/** Private event property that marks our copies. Marked events are never used as a source. */
const MARK = "calendarSyncRule";

const Time = T.Object({
  date: T.Optional(T.String()),
  dateTime: T.Optional(T.String()),
});
const Person = T.Object({
  email: T.Optional(T.String()),
  self: T.Optional(T.Boolean()),
  responseStatus: T.Optional(T.String()),
});
const GoogleEvent = T.Object({
  id: T.String(),
  status: T.String(),
  eventType: T.Optional(T.String()),
  summary: T.Optional(T.String()),
  description: T.Optional(T.String()),
  location: T.Optional(T.String()),
  start: T.Optional(Time),
  end: T.Optional(Time),
  recurringEventId: T.Optional(T.String()),
  organizer: T.Optional(Person),
  attendees: T.Optional(T.Array(Person)),
  transparency: T.Optional(T.String()),
  visibility: T.Optional(T.String()),
  extendedProperties: T.Optional(
    T.Object({ private: T.Optional(T.Record(T.String(), T.String())) }),
  ),
});
// "items" is required, so that a malformed answer is never taken for an empty calendar.
const EventPage = T.Object({
  items: T.Array(GoogleEvent),
  nextPageToken: T.Optional(T.String()),
});
const CalendarPage = T.Object({
  items: T.Array(
    T.Object({
      id: T.String(),
      summary: T.String(),
      summaryOverride: T.Optional(T.String()),
      backgroundColor: T.Optional(T.String()),
      accessRole: T.String(),
    }),
  ),
  nextPageToken: T.Optional(T.String()),
});
const ErrorBody = T.Object({
  error: T.Object({ errors: T.Array(T.Object({ reason: T.String() })) }),
});

interface Options {
  api: string;
  /** Must not return a cached token if renew is true. */
  token: (renew: boolean) => Promise<string>;
  /** First retry delay in milliseconds. It doubles with every attempt. */
  retryDelay?: number;
}

export function connectGoogle({
  api,
  token,
  retryDelay = 1000,
}: Options): Connection {
  async function request(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<Response> {
    let renew = false;
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(api + path, {
        method,
        headers: {
          authorization: `Bearer ${await token(renew)}`,
          "content-type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      }).catch(() => null);
      // Google can end an access token early. Only a fresh one shows whether the login still works.
      if (response?.status === 401 && !renew) {
        renew = true;
        continue;
      }
      if (response && !(await isTemporary(response))) return response;
      if (attempt >= 3) throw new SyncError("failed", "googleBusy");
      await Bun.sleep(retryDelay * 2 ** attempt * (1 + Math.random() / 2));
    }
  }

  async function parse<S extends TSchema>(
    schema: S,
    response: Response,
  ): Promise<Static<S>> {
    if (!response.ok) throw failure(response.status);
    const body: unknown = await response.json().catch(() => null);
    if (!Value.Check(schema, body))
      throw new SyncError("failed", "googleAnswer");
    return body;
  }

  async function pages<S extends typeof EventPage | typeof CalendarPage>(
    schema: S,
    path: string,
    query: Record<string, string>,
  ) {
    const items: Static<S>["items"][number][] = [];
    let pageToken: string | undefined;
    do {
      const search = new URLSearchParams({
        ...query,
        ...(pageToken ? { pageToken } : {}),
      });
      const page: Static<S> = await parse(
        schema,
        await request("GET", `${path}?${search}`),
      );
      items.push(...page.items);
      pageToken = page.nextPageToken;
    } while (pageToken);
    return items;
  }

  const eventsPath = (calendarId: string) =>
    `/calendars/${encodeURIComponent(calendarId)}/events`;

  /** Whether the event exists and was created by this rule. */
  async function owns(
    calendarId: string,
    eventId: string,
    ruleId: string,
  ): Promise<boolean> {
    const response = await request(
      "GET",
      `${eventsPath(calendarId)}/${eventId}`,
    );
    if (response.status === 404 || response.status === 410) return false;
    const event = await parse(GoogleEvent, response);
    return (
      event.status !== "cancelled" &&
      event.extendedProperties?.private?.[MARK] === ruleId
    );
  }

  return {
    async calendars() {
      const items = await pages(CalendarPage, "/users/me/calendarList", {
        maxResults: "250",
      });
      return items.map((item) => ({
        externalId: item.id,
        name: item.summaryOverride ?? item.summary,
        color: item.backgroundColor ?? null,
        writable: item.accessRole === "owner" || item.accessRole === "writer",
      }));
    },

    async events(calendarId, from, to) {
      const items = await pages(EventPage, eventsPath(calendarId), {
        singleEvents: "true",
        maxResults: "2500",
        timeMin: from.toISOString(),
        timeMax: to.toISOString(),
      });
      return items
        .filter(
          (item) =>
            item.status !== "cancelled" && item.eventType !== "workingLocation",
        )
        .filter((item) => !item.extendedProperties?.private?.[MARK])
        .map(toEvent);
    },

    writer: {
      async create(calendarId, eventId, ruleId, copy) {
        const body = { id: eventId, ...toBody(copy, ruleId) };
        const response = await request(
          "POST",
          `${eventsPath(calendarId)}?sendUpdates=none`,
          body,
        );
        if (response.status === 409) return false;
        if (!response.ok) throw failure(response.status);
        return true;
      },
      async update(calendarId, eventId, ruleId, copy) {
        if (!(await owns(calendarId, eventId, ruleId))) return false;
        const path = `${eventsPath(calendarId)}/${eventId}?sendUpdates=none`;
        const response = await request("PUT", path, toBody(copy, ruleId));
        if (!response.ok) throw failure(response.status);
        return true;
      },
      async remove(calendarId, eventId, ruleId) {
        if (!(await owns(calendarId, eventId, ruleId))) return;
        const response = await request(
          "DELETE",
          `${eventsPath(calendarId)}/${eventId}?sendUpdates=none`,
        );
        if (!response.ok && response.status !== 404 && response.status !== 410)
          throw failure(response.status);
      },
    },
  };
}

async function isTemporary(response: Response): Promise<boolean> {
  if (response.status === 429 || response.status >= 500) return true;
  if (response.status !== 403) return false;
  const body: unknown = await response
    .clone()
    .json()
    .catch(() => null);
  return (
    Value.Check(ErrorBody, body) &&
    body.error.errors.some(({ reason }) => /rateLimitExceeded/i.test(reason))
  );
}

function failure(status: number): SyncError {
  if (status === 401) return new SyncError("reauth", "googleLogin");
  if (status === 403) return new SyncError("failed", "googleRefused");
  if (status === 404) return new SyncError("failed", "googleCalendarGone");
  return new SyncError(status === 400 ? "rejected" : "failed", "googleStatus", {
    status,
  });
}

function toBody(copy: EventCopy, ruleId: string) {
  const time = (value: string) =>
    copy.allDay ? { date: value } : { dateTime: value };
  return {
    summary: copy.title,
    description: copy.description,
    location: copy.location,
    start: time(copy.start),
    end: time(copy.end),
    ...(copy.color ? { colorId: copy.color } : {}),
    transparency: copy.free ? "transparent" : "opaque",
    visibility: copy.private ? "private" : "default",
    reminders: { useDefault: copy.reminders },
    extendedProperties: { private: { [MARK]: ruleId } },
  };
}

function toEvent(item: Static<typeof GoogleEvent>): CalendarEvent {
  const time = (value: Static<typeof Time> | undefined) => {
    const text =
      value?.date ??
      (value?.dateTime && new Date(value.dateTime).toISOString());
    if (!text) throw new SyncError("failed", "googleAnswer");
    return text;
  };
  const response = item.attendees?.find(
    (person) => person.self,
  )?.responseStatus;
  return {
    key: item.id,
    title: item.summary ?? "",
    description: item.description ?? "",
    location: item.location ?? "",
    start: time(item.start),
    end: time(item.end),
    allDay: item.start?.date !== undefined,
    recurring: item.recurringEventId !== undefined,
    organizer: item.organizer?.email ?? "",
    attendees: item.attendees?.flatMap((person) => person.email ?? []) ?? [],
    categories: [],
    showAs:
      item.transparency === "transparent"
        ? "free"
        : item.eventType === "outOfOffice"
          ? "away"
          : "busy",
    visibility:
      item.visibility === "private" || item.visibility === "confidential"
        ? "private"
        : "public",
    response:
      response === "accepted" ||
      response === "tentative" ||
      response === "declined"
        ? response
        : "none",
  };
}
