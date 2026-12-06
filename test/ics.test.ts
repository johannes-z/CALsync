import { afterAll, describe, expect, test } from "bun:test";
import {
  fetchFeed,
  isPublicAddress,
  parseFeed,
  parseIsolated,
} from "../src/server/ics.ts";

const ZONE = `BEGIN:VTIMEZONE
TZID:W. Europe Standard Time
BEGIN:STANDARD
DTSTART:16010101T030000
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=10
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:16010101T020000
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=3
END:DAYLIGHT
END:VTIMEZONE`;
const feed = (...events: string[]) =>
  [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    ZONE,
    ...events.map((event) => `BEGIN:VEVENT\n${event}\nEND:VEVENT`),
    "END:VCALENDAR",
    "",
  ].join("\n");
const local = (name: string, time: string) =>
  `${name};TZID=W. Europe Standard Time:${time}`;
const parse = (text: string) =>
  parseFeed(
    text,
    new Date("2026-10-01T00:00:00Z"),
    new Date("2026-12-01T00:00:00Z"),
  );
const weekly = `UID:a\nSUMMARY:Standup\n${local("DTSTART", "20261020T090000")}\n${local("DTEND", "20261020T100000")}\nRRULE:FREQ=WEEKLY;COUNT=3`;

describe("parseFeed", () => {
  test("recurring events keep their local time when the clocks change", () => {
    expect(parse(feed(weekly)).map(({ start }) => start)).toEqual([
      "2026-10-20T07:00:00.000Z",
      "2026-10-27T08:00:00.000Z",
      "2026-11-03T08:00:00.000Z",
    ]);
  });

  test("a moved occurrence replaces the original and keeps its key", () => {
    const moved = `UID:a\nSUMMARY:Moved\n${local("RECURRENCE-ID", "20261027T090000")}\n${local("DTSTART", "20261028T140000")}\n${local("DTEND", "20261028T150000")}`;
    const before = parse(feed(weekly));
    const after = parse(feed(weekly, moved));
    expect(after).toHaveLength(3);
    expect(after.find(({ title }) => title === "Moved")?.start).toBe(
      "2026-10-28T13:00:00.000Z",
    );
    expect(after.map(({ key }) => key).sort()).toEqual(
      before.map(({ key }) => key).sort(),
    );
  });

  test("a moved occurrence given in UTC also replaces the original", () => {
    const moved =
      "UID:a\nSUMMARY:Moved\nRECURRENCE-ID:20261027T080000Z\nDTSTART:20261028T130000Z\nDTEND:20261028T140000Z";
    expect(parse(feed(weekly, moved))).toHaveLength(3);
  });

  test("cancelled and excluded occurrences are left out", () => {
    const cancelled = `UID:a\nSTATUS:CANCELLED\n${local("RECURRENCE-ID", "20261027T090000")}\n${local("DTSTART", "20261027T090000")}\n${local("DTEND", "20261027T100000")}`;
    expect(parse(feed(weekly, cancelled))).toHaveLength(2);
    expect(
      parse(feed(`${weekly}\n${local("EXDATE", "20261027T090000")}`)),
    ).toHaveLength(2);
  });

  test("events without a UID get their own, also when downloaded again", () => {
    const plain = (title: string, stamp: string) =>
      `SUMMARY:${title}\nDTSTAMP:${stamp}\nDTSTART:20261105T100000Z\nDTEND:20261105T110000Z`;
    const keys = (stamp: string) =>
      parse(feed(plain("A", stamp), plain("B", stamp))).map(({ key }) => key);
    expect(new Set(keys("20261101T000000Z")).size).toBe(2);
    expect(keys("20261102T000000Z")).toEqual(keys("20261101T000000Z"));
  });

  test("all-day events are dates, also when Outlook writes midnights", () => {
    const dates =
      "UID:b\nDTSTART;VALUE=DATE:20261105\nDTEND;VALUE=DATE:20261106";
    const midnights = `UID:c\n${local("DTSTART", "20261105T000000")}\n${local("DTEND", "20261106T000000")}\nX-MICROSOFT-CDO-ALLDAYEVENT:TRUE`;
    for (const item of parse(feed(dates, midnights))) {
      expect(item).toMatchObject({
        allDay: true,
        start: "2026-11-05",
        end: "2026-11-06",
      });
    }
  });

  test("availability comes from Outlook's own property first", () => {
    const base = "UID:d\nDTSTART:20261105T100000Z\nDTEND:20261105T110000Z\n";
    expect(
      parse(feed(`${base}X-MICROSOFT-CDO-BUSYSTATUS:OOF`))[0]?.showAs,
    ).toBe("away");
    expect(parse(feed(`${base}TRANSP:TRANSPARENT`))[0]?.showAs).toBe("free");
  });

  test("incomplete or ambiguous feeds are errors, not empty calendars", () => {
    expect(() => parse(feed(weekly).replace(/END:VCALENDAR\s*$/, ""))).toThrow(
      "complete",
    );
    expect(() => parse("<html>Service unavailable</html>")).toThrow("complete");
    expect(() =>
      parse(
        feed(
          "UID:e\nDTSTART;TZID=Nowhere:20261105T100000\nDTEND;TZID=Nowhere:20261105T110000",
        ),
      ),
    ).toThrow("Nowhere");
  });
});

test("an endless recurrence rule is stopped without blocking the server", async () => {
  const endless =
    "UID:f\nDTSTART:20200101T000000Z\nDTEND:20200101T010000Z\nRRULE:FREQ=DAILY;BYMONTH=2;BYMONTHDAY=30";
  let ticks = 0;
  const timer = setInterval(() => ticks++, 10);
  await expect(
    parseIsolated(feed(endless), new Date(), new Date(), 300),
  ).rejects.toThrow("too long");
  clearInterval(timer);
  expect(ticks).toBeGreaterThan(5);
  const range = [new Date("2026-10-01"), new Date("2026-12-01")] as const;
  expect(await parseIsolated(feed(weekly), ...range)).toHaveLength(3);
});

describe("fetchFeed", () => {
  const server = Bun.serve({
    port: 0,
    fetch: (request) =>
      new URL(request.url).pathname === "/redirect"
        ? Response.redirect("/feed")
        : new Response("content"),
  });
  afterAll(() => server.stop(true));

  test.each([
    "127.0.0.1",
    "10.1.2.3",
    "169.254.169.254",
    "192.168.1.1",
    "::1",
    "fd00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "2002:7f00:1::",
  ])("%s is not public", (address) =>
    expect(isPublicAddress(address)).toBe(false),
  );
  test.each(["8.8.8.8", "2606:4700::1111"])("%s is public", (address) =>
    expect(isPublicAddress(address)).toBe(true),
  );

  test("private servers are refused, by address and by name", async () => {
    await expect(
      fetchFeed(`http://127.0.0.1:${server.port}/feed`, false),
    ).rejects.toThrow("private network");
    await expect(
      fetchFeed(`http://localhost:${server.port}/feed`, false),
    ).rejects.toThrow("private network");
    await expect(
      fetchFeed(`http://[::ffff:127.0.0.1]:${server.port}/feed`, false),
    ).rejects.toThrow("private network");
    await expect(fetchFeed("file:///etc/passwd", false)).rejects.toThrow(
      "not a valid",
    );
  });

  test("redirects are followed when private servers are allowed", async () => {
    expect(
      await fetchFeed(`http://localhost:${server.port}/redirect`, true),
    ).toBe("content");
  });
});
