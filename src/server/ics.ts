import ICAL from "ical.js";
import type { Problem, ProblemCode } from "../problems.ts";
import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { sha256 } from "./crypto.ts";
import { type CalendarEvent, type Connection, SyncError } from "./event.ts";

const MAX_BYTES = 20 * 1024 * 1024;
const TIMEOUT = 30_000;
const MAX_OCCURRENCES = 50_000;

export function connectFeed(
  url: string,
  name: string,
  allowPrivate: boolean,
): Connection {
  return {
    calendars: async () => [
      { externalId: "feed", name, color: null, writable: false },
    ],
    events: async (_, from, to) =>
      parseIsolated(await fetchFeed(url, allowPrivate), from, to),
  };
}

const privateAddresses = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const)
  privateAddresses.addSubnet(net, prefix, "ipv4");

/** Public IPv6 is 2000::/3. Within it, 6to4 and NAT64-style ranges can embed private IPv4 addresses. */
const publicIPv6 = new BlockList();
publicIPv6.addSubnet("2000::", 3, "ipv6");
const embeddingIPv6 = new BlockList();
embeddingIPv6.addSubnet("2002::", 16, "ipv6");
embeddingIPv6.addSubnet("2001::", 32, "ipv6");

export function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) return !privateAddresses.check(address, "ipv4");
  return (
    publicIPv6.check(address, "ipv6") && !embeddingIPv6.check(address, "ipv6")
  );
}

const notPublic = () => new SyncError("failed", "feedPrivate");

/** Checks the very address that is connected to, so DNS cannot change between check and use. */
const publicLookup: LookupFunction = (host, options, callback) =>
  lookup(host, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "");
    const first = addresses[0];
    if (!first || !addresses.every(({ address }) => isPublicAddress(address)))
      return callback(notPublic(), "");
    if (options.all) callback(null, addresses);
    else callback(null, first.address, first.family);
  });

export async function fetchFeed(
  address: string,
  allowPrivate: boolean,
  redirects = 5,
): Promise<string> {
  const url = URL.canParse(address)
    ? new URL(address.replace(/^webcal:/i, "https:"))
    : null;
  if (!url || !/^https?:$/.test(url.protocol))
    throw new SyncError("failed", "feedAddress");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  // Literal IP addresses never reach the lookup function.
  if (!allowPrivate && isIP(host) && !isPublicAddress(host)) throw notPublic();

  const result = await new Promise<{ redirect: string } | { text: string }>(
    (resolve, reject) => {
      const request = (url.protocol === "https:" ? https : http).get(
        url,
        {
          agent: false,
          signal: AbortSignal.timeout(TIMEOUT),
          headers: { "user-agent": "calendar-sync", accept: "text/calendar" },
          ...(allowPrivate ? {} : { lookup: publicLookup }),
        },
        (response) => {
          const status = response.statusCode ?? 0;
          const { location } = response.headers;
          if (status >= 300 && status < 400 && location) {
            response.destroy();
            return resolve({ redirect: new URL(location, url).href });
          }
          if (status !== 200) {
            response.destroy();
            return reject(new SyncError("failed", "feedStatus", { status }));
          }
          const chunks: Buffer[] = [];
          let size = 0;
          response.on("data", (chunk: Buffer) => {
            chunks.push(chunk);
            size += chunk.length;
            if (size > MAX_BYTES) {
              response.destroy();
              reject(new SyncError("failed", "feedSize"));
            }
          });
          response.on("end", () =>
            resolve({ text: Buffer.concat(chunks).toString("utf8") }),
          );
          response.on("error", reject);
          response.on("aborted", () =>
            reject(new SyncError("failed", "feedInterrupted")),
          );
        },
      );
      request.on("error", reject);
    },
  ).catch((error: unknown) => {
    // Low-level messages can contain the secret feed address.
    throw error instanceof SyncError
      ? error
      : new SyncError("failed", "feedUnreachable");
  });

  if ("text" in result) return result.text;
  if (redirects === 0) throw new SyncError("failed", "feedRedirects");
  return fetchFeed(result.redirect, allowPrivate, redirects - 1);
}

export type ParseReply = { events: CalendarEvent[] } | { problem: Problem };

// A stoppable worker, as impossible recurrences such as every 30 February make ical.js loop forever.
export async function parseIsolated(
  text: string,
  from: Date,
  to: Date,
  timeout = 15_000,
): Promise<CalendarEvent[]> {
  const worker = new Worker(new URL("./ics-worker.ts", import.meta.url));
  const { promise, resolve, reject } = Promise.withResolvers<CalendarEvent[]>();
  const fail = (code: ProblemCode, params?: Problem["params"]) =>
    reject(new SyncError("failed", code, params));
  const timer = setTimeout(() => fail("feedSlow"), timeout);
  worker.onmessage = ({ data }: MessageEvent<ParseReply>) =>
    "events" in data
      ? resolve(data.events)
      : fail(data.problem.code, data.problem.params);
  worker.onerror = () => fail("feedUnreadable");
  worker.postMessage([text, from, to]);
  try {
    return await promise;
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}

export function parseFeed(text: string, from: Date, to: Date): CalendarEvent[] {
  let calendar: ICAL.Component;
  try {
    // A truncated download lacks the closing line and must not be read as "events were deleted".
    if (!/END:VCALENDAR\s*$/i.test(text)) throw new Error("incomplete");
    calendar = new ICAL.Component(ICAL.parse(text));
  } catch {
    throw new SyncError("failed", "feedIncomplete");
  }

  const series = new Map<
    string,
    { master?: ICAL.Component; exceptions: ICAL.Component[] }
  >();
  for (const component of calendar.getAllSubcomponents("vevent")) {
    const uid = uidOf(component);
    const entry = series.get(uid) ?? { exceptions: [] };
    if (component.hasProperty("recurrence-id"))
      entry.exceptions.push(component);
    else entry.master = component;
    series.set(uid, entry);
  }

  const events: CalendarEvent[] = [];
  const add = (
    uid: string,
    component: ICAL.Component,
    start: ICAL.Time,
    end: ICAL.Time,
    id: ICAL.Time | null,
  ) => {
    if (component.getFirstPropertyValue("status") === "CANCELLED") return;
    const event = toEvent(uid, component, start, end, id);
    if (
      Date.parse(event.end) > from.getTime() &&
      Date.parse(event.start) < to.getTime()
    )
      events.push(event);
  };

  for (const [uid, { master, exceptions }] of series) {
    for (const component of [master, ...exceptions])
      if (component) checkTimeZone(component);
    const replaced = new Set(
      exceptions.map((component) => occurrenceId(recurrenceId(component))),
    );
    // Exceptions are added on their own, as they may have been moved into or out of the range.
    for (const component of exceptions) {
      const event = new ICAL.Event(component);
      add(
        uid,
        component,
        event.startDate,
        event.endDate,
        recurrenceId(component),
      );
    }
    if (!master) continue;
    const event = new ICAL.Event(master, { exceptions: [] });
    if (!event.isRecurring()) {
      add(uid, master, event.startDate, event.endDate, null);
      continue;
    }
    const iterator = event.iterator();
    let count = 0;
    for (
      let next = iterator.next();
      next && next.toJSDate() < to;
      next = iterator.next()
    ) {
      if (++count > MAX_OCCURRENCES)
        throw new SyncError("failed", "feedRepeats");
      if (replaced.has(occurrenceId(next))) continue;
      const end = next.clone();
      end.addDuration(event.duration);
      add(uid, master, next, end, next);
    }
  }
  return events;
}

/** Without a UID, from what stays the same between downloads, unlike DTSTAMP, so the event is not copied anew each time. */
function uidOf(component: ICAL.Component) {
  const text = (name: string) =>
    String(component.getFirstProperty(name)?.toICALString() ?? "");
  return (
    String(component.getFirstPropertyValue("uid") ?? "") ||
    sha256(["summary", "dtstart", "dtend", "rrule"].map(text).join("\n"))
  );
}

function recurrenceId(component: ICAL.Component) {
  const value = component.getFirstPropertyValue("recurrence-id");
  if (!(value instanceof ICAL.Time))
    throw new SyncError("failed", "feedUnreadable");
  return value;
}

/** Feeds may give the same moment in UTC in one place and in local time in another. */
const occurrenceId = (time: ICAL.Time) =>
  time.isDate ? time.toString() : time.toJSDate().toISOString();

/** ical.js silently treats an undefined time zone as local time, which would shift events. */
function checkTimeZone(component: ICAL.Component) {
  for (const name of ["dtstart", "dtend"]) {
    const property = component.getFirstProperty(name);
    const value = property?.getFirstValue();
    const time = value instanceof ICAL.Time ? value : undefined;
    if (
      property?.getParameter("tzid") &&
      time?.zone === ICAL.Timezone.localTimezone
    ) {
      throw new SyncError("failed", "feedTimeZone", {
        zone: String(property.getParameter("tzid")),
      });
    }
  }
}

function toEvent(
  uid: string,
  component: ICAL.Component,
  start: ICAL.Time,
  end: ICAL.Time,
  id: ICAL.Time | null,
): CalendarEvent {
  const text = (name: string) =>
    String(component.getFirstPropertyValue(name) ?? "");
  const mail = (value: unknown) => String(value ?? "").replace(/^mailto:/i, "");
  const allDay =
    start.isDate ||
    text("x-microsoft-cdo-alldayevent").toUpperCase() === "TRUE";
  const format = (time: ICAL.Time) =>
    allDay ? time.toString().slice(0, 10) : time.toJSDate().toISOString();
  const busy = text("x-microsoft-cdo-busystatus").toUpperCase();
  return {
    key: id ? `${uid}/${occurrenceId(id)}` : uid,
    uid,
    title: text("summary"),
    description: text("description"),
    location: text("location"),
    start: format(start),
    end: format(end),
    allDay,
    recurring: id !== null,
    organizer: mail(component.getFirstPropertyValue("organizer")),
    attendees: component
      .getAllProperties("attendee")
      .map((property) => mail(property.getFirstValue())),
    categories: component
      .getAllProperties("categories")
      .flatMap((property) => property.getValues().map(String)),
    showAs:
      busy === "FREE" ||
      (!busy && text("transp").toUpperCase() === "TRANSPARENT")
        ? "free"
        : busy === "TENTATIVE"
          ? "tentative"
          : busy === "OOF"
            ? "away"
            : "busy",
    visibility: /^(PRIVATE|CONFIDENTIAL)$/i.test(text("class"))
      ? "private"
      : "public",
    response: "none", // Published feeds do not say who "you" are.
  };
}
