import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { Services } from "../src/server/accounts.ts";
import { createApp } from "../src/server/app.ts";
import { eventCache } from "../src/server/cache.ts";
import { loadConfig } from "../src/server/config.ts";
import { Vault } from "../src/server/crypto.ts";
import { openDatabase } from "../src/server/db.ts";
import { parseFeed } from "../src/server/ics.ts";
import { Synchronizer } from "../src/server/sync.ts";
import { type FakeGoogle, startFakeGoogle } from "./fake-google.ts";
import { present, rule, testConfig } from "./helpers.ts";

const ORIGIN = "http://localhost:3999";
let google: FakeGoogle;
let app: ReturnType<typeof createApp>;
let db: ReturnType<typeof openDatabase>;
let synchronizer: Synchronizer;
let services: Services;

const { log, error } = console;
beforeAll(async () => {
  console.log = console.error = () => {};
  google = await startFakeGoogle();
  const config = loadConfig(
    testConfig(google.url, { ALLOW_PRIVATE_FEEDS: "true" }),
  );
  db = openDatabase(":memory:");
  services = { config, db, vault: await Vault.create(config.secretKey) };
  synchronizer = new Synchronizer(services);
  app = createApp(services, synchronizer);
});
afterAll(() => {
  Object.assign(console, { log, error });
  google.stop();
});

/** A browser with its own cookies. */
function browser(server = app) {
  const cookies = new Map<string, string>();
  async function send(
    method: string,
    path: string,
    body?: unknown,
    origin = ORIGIN,
  ) {
    const response = await server.handle(
      new Request(ORIGIN + path, {
        method,
        headers: {
          cookie: [...cookies]
            .map(([name, value]) => `${name}=${value}`)
            .join("; "),
          ...(method === "GET"
            ? {}
            : { origin, "content-type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    for (const line of response.headers.getSetCookie()) {
      const [, name = "", value = ""] = line.match(/^([^=]+)=([^;]*)/) ?? [];
      cookies.set(name, value);
    }
    return response;
  }
  /** Returns where the user ends up. */
  async function visit(path: string) {
    const away = (await send("GET", path)).headers.get("location") ?? "";
    const back =
      (await fetch(away, { redirect: "manual" })).headers.get("location") ?? "";
    return (await send("GET", back.replace(ORIGIN, ""))).headers.get(
      "location",
    );
  }
  const json = async (method: string, path: string, body?: unknown) =>
    (await send(method, path, body)).json();
  return { send, visit, json, cookies };
}

async function signedIn(sub: string, email: string, server = app) {
  google.state.person = { sub, email, email_verified: true, name: email };
  const user = browser(server);
  expect(await user.visit("/auth/login/test")).toBe(`${ORIGIN}/`);
  return user;
}

test("only people on the allowlist with a verified email get in", async () => {
  expect((await browser().send("GET", "/api/me")).status).toBe(401);
  google.state.person = {
    sub: "9",
    email: "stranger@example.com",
    email_verified: true,
    name: "",
  };
  expect(await browser().visit("/auth/login/test")).toContain("not-allowed");
  google.state.person = {
    sub: "9",
    email: "me@example.com",
    email_verified: false,
    name: "",
  };
  expect(await browser().visit("/auth/login/test")).toContain("not-allowed");
});

test("a login cannot be finished in another browser", async () => {
  const away =
    (await browser().send("GET", "/auth/login/test")).headers.get("location") ??
    "";
  const back =
    (await fetch(away, { redirect: "manual" })).headers.get("location") ?? "";
  const victim = browser();
  expect(
    (await victim.send("GET", back.replace(ORIGIN, ""))).headers.get(
      "location",
    ),
  ).toContain("error=login-cookie");
  expect(victim.cookies.get("session")).toBeUndefined();
});

test("other sites cannot act for a signed-in user, and signing out ends the session", async () => {
  const me = await signedIn("1", "me@example.com");
  expect(
    (await me.send("DELETE", "/api/me", undefined, "https://evil.example"))
      .status,
  ).toBe(403);
  const stolen = me.cookies.get("session") ?? "";
  await me.send("POST", "/auth/logout");
  me.cookies.set("session", stolen);
  expect((await me.send("GET", "/api/me")).status).toBe(401);
});

test("from connecting Google to synced copies, invisible to other users", async () => {
  const me = await signedIn("1", "me@example.com");
  expect(await me.visit("/auth/google")).toBe(`${ORIGIN}/accounts`);
  const [account] = await me.json("GET", "/api/accounts");
  expect(account.credentials).toBeUndefined();
  const calendar = (name: string) =>
    account.calendars.find((item: { name: string }) => item.name === name).id;
  const config = rule({
    sources: [calendar("primary")],
    destinations: [calendar("work")],
  });

  google.add("primary", "Dentist", {});
  await me.json("POST", `/api/accounts/${account.id}/refresh`, {});
  const preview = await me.json("POST", "/api/rules/preview", config);
  expect(preview).toMatchObject([
    { title: "Dentist", included: true, filter: null },
  ]);
  const { id } = await me.json("POST", "/api/rules", config);
  expect(await me.json("POST", `/api/rules/${id}/sync`, {})).toMatchObject({
    status: "done",
    created: 1,
  });
  expect(await me.json("GET", "/api/rules")).toMatchObject([
    { id, copies: 1, cleanup: null, lastRun: { status: "done" } },
  ]);

  // The calendar shows the original once, and where it was copied.
  google.add("primary", "Party", {});
  // Events are cached. A refresh, like a sync, reads them again at once.
  await me.json("POST", `/api/accounts/${account.id}/refresh`, {});
  const range = new URLSearchParams({
    from: new Date(Date.now() - 864e5).toISOString(),
    to: new Date(Date.now() + 6 * 864e5).toISOString(),
  });
  const view = await me.json("GET", `/api/events?${range}`);
  expect(view.problems).toEqual([]);
  expect(view.events).toHaveLength(2);
  expect(view.events).toContainEqual(
    expect.objectContaining({
      title: "Dentist",
      rules: [{ ruleId: id, included: true, filter: null, copied: true }],
    }),
  );
  expect(view.events).toContainEqual(
    expect.objectContaining({
      title: "Party",
      rules: [{ ruleId: id, included: true, filter: null, copied: false }],
    }),
  );
  expect((await me.send("GET", "/api/events?from=x&to=y")).status).toBe(422);

  // One unreadable calendar does not hide the others.
  google.state.intercept = (_, path) =>
    path.startsWith("/calendars/work")
      ? new Response(null, { status: 404 })
      : null;
  await me.json("POST", `/api/accounts/${account.id}/refresh`, {});
  const partial = await me.json("GET", `/api/events?${range}`);
  expect(partial.events).toHaveLength(2);
  expect(partial.problems).toMatchObject([
    { problem: { code: "googleCalendarGone" } },
  ]);
  google.state.intercept = null;

  const other = await signedIn("2", "other@example.com");
  expect(await other.json("GET", "/api/accounts")).toEqual([]);
  expect(await other.json("GET", `/api/events?${range}`)).toEqual({
    events: [],
    problems: [],
  });
  expect(await other.json("GET", "/api/rules")).toEqual([]);
  expect(await other.json("GET", "/api/runs")).toEqual([]);
  for (const [method, path, body] of [
    ["POST", "/api/rules", config],
    ["POST", "/api/rules/preview", config],
    ["PUT", `/api/rules/${id}`, config],
    ["POST", `/api/rules/${id}/sync`, {}],
    ["POST", `/api/rules/${id}/delete-copies`],
    ["DELETE", `/api/rules/${id}`],
    ["POST", `/api/accounts/${account.id}/refresh`, {}],
    ["DELETE", `/api/accounts/${account.id}`],
  ] as const)
    expect((await other.send(method, path, body)).status).toBe(422);

  expect((await me.json("DELETE", "/api/me")).message).toContain("rules first");
  expect(
    (await me.json("DELETE", `/api/accounts/${account.id}`)).message,
  ).toContain("still uses");
  expect((await me.send("DELETE", `/api/rules/${id}`)).status).toBe(200);
  await synchronizer.idle();
  expect(google.live("work")).toHaveLength(0);
  expect(await me.json("GET", "/api/rules")).toEqual([]);
});

test("feeds are checked, stored encrypted, and cannot be a destination", async () => {
  const feed = Bun.serve({
    port: 0,
    fetch: () => new Response("BEGIN:VCALENDAR\nVERSION:2.0\nEND:VCALENDAR\n"),
  });
  const me = await signedIn("1", "me@example.com");
  const url = `http://localhost:${feed.port}/secret-address`;
  expect(
    (
      await me.json("POST", "/api/accounts/feed", {
        name: "Work",
        url: google.url,
      })
    ).message,
  ).toBeDefined();
  expect(
    (await me.send("POST", "/api/accounts/feed", { name: "Work", url })).status,
  ).toBe(200);
  expect(
    (await me.json("POST", "/api/accounts/feed", { name: "Again", url }))
      .message,
  ).toContain("already");
  expect(
    JSON.stringify(db.query("SELECT * FROM accounts").all()),
  ).not.toContain("secret-address");

  const accounts: { provider: string; calendars: { id: string }[] }[] =
    await me.json("GET", "/api/accounts");
  const id = (provider: string) =>
    accounts.find((account) => account.provider === provider)?.calendars[0]
      ?.id ?? "";
  const backwards = rule({
    sources: [id("google")],
    destinations: [id("ics")],
  });
  expect((await me.json("POST", "/api/rules", backwards)).message).toContain(
    "read-only",
  );
  await feed.stop(true);
});

test("a revoked Google login asks the user to reconnect", async () => {
  const me = await signedIn("1", "me@example.com");
  await me.visit("/auth/google");
  google.state.revoked = true;
  const account = (await me.json("GET", "/api/accounts")).find(
    (item: { provider: string }) => item.provider === "google",
  );
  expect(
    (await me.json("POST", `/api/accounts/${account.id}/refresh`, {})).message,
  ).toContain("Reconnect");
  google.state.revoked = false;
});

test("refreshing an account adds new calendars and drops vanished ones nothing uses", async () => {
  const me = await signedIn("41", "me@example.com");
  await me.visit("/auth/google");
  const names = async () => {
    const [account] = await me.json("GET", "/api/accounts");
    return {
      id: account.id as string,
      calendars: account.calendars as { id: string; name: string }[],
    };
  };
  const { id } = await names();
  google.addCalendar("Holidays");
  google.addCalendar("Old");
  await me.json("POST", `/api/accounts/${id}/refresh`, {});
  const { calendars } = await names();
  expect(calendars.map((calendar) => calendar.name)).toContain("Holidays");
  const idOf = (name: string) =>
    present(calendars.find((calendar) => calendar.name === name)).id;
  const { id: ruleId } = await me.json(
    "POST",
    "/api/rules",
    rule({ sources: [idOf("Old")], destinations: [idOf("work")] }),
  );

  google.removeCalendar("Holidays");
  google.removeCalendar("Old");
  await me.json("POST", `/api/accounts/${id}/refresh`, {});
  // A rule still uses Old, and would lose track of its copies without it.
  const left = (await names()).calendars.map((calendar) => calendar.name);
  expect(left).not.toContain("Holidays");
  expect(left).toContain("Old");

  await me.send("DELETE", `/api/rules/${ruleId}?copies=keep`);
  await me.json("POST", `/api/accounts/${id}/refresh`, {});
  expect(
    (await names()).calendars.map((calendar) => calendar.name),
  ).not.toContain("Old");
});

test("rules need no name, and are then called by their calendars", async () => {
  const me = await signedIn("42", "me@example.com");
  await me.visit("/auth/google");
  const [account] = await me.json("GET", "/api/accounts");
  const idOf = (name: string) =>
    account.calendars.find(
      (calendar: { name: string }) => calendar.name === name,
    ).id;
  const { id } = await me.json(
    "POST",
    "/api/rules",
    rule({
      name: "",
      sources: [idOf("primary")],
      destinations: [idOf("work")],
    }),
  );
  expect(id).toBeString();
  expect((await me.json("DELETE", `/api/accounts/${account.id}`)).message).toBe(
    '"primary → work" still uses this account.',
  );
  await me.send("DELETE", `/api/rules/${id}?copies=keep`);
});

test("settings belong to the account", async () => {
  const me = await signedIn("51", "me@example.com");
  expect((await me.json("GET", "/api/me")).settings).toEqual({
    weekStart: 1,
    theme: "system",
    language: null,
  });
  const chosen = { weekStart: 0, theme: "dark", language: "de" };
  expect((await me.send("PUT", "/api/settings", chosen)).status).toBe(200);
  expect((await me.json("GET", "/api/me")).settings).toEqual(chosen);
  // Also in another browser of the same account.
  expect(
    (await (await signedIn("51", "me@example.com")).json("GET", "/api/me"))
      .settings,
  ).toEqual(chosen);
  expect(
    (await me.send("PUT", "/api/settings", { ...chosen, weekStart: 3 })).status,
  ).toBe(422);
  const other = await signedIn("52", "other@example.com");
  expect((await other.json("GET", "/api/me")).settings.theme).toBe("system");
});

test("everything moves to another server, replacing what is there, and is never copied twice", async () => {
  google.reset(["primary", "work"]);
  const me = await signedIn("71", "me@example.com");
  await me.visit("/auth/google");
  const [account] = await me.json("GET", "/api/accounts");
  const calendar = (name: string) =>
    account.calendars.find((item: { name: string }) => item.name === name).id;
  await me.send("PUT", "/api/settings", {
    weekStart: 0,
    theme: "dark",
    language: "de",
  });
  google.add("primary", "Dentist", {});
  const { id } = await me.json(
    "POST",
    "/api/rules",
    rule({ sources: [calendar("primary")], destinations: [calendar("work")] }),
  );
  await me.json("POST", `/api/rules/${id}/sync`, {});
  const { name, timeZone, otherwise } = rule();
  await me.json("POST", "/api/feeds", {
    name,
    timeZone,
    otherwise,
    sources: [calendar("primary")],
    filters: [],
    appearance: { title: "{event_name}", description: false, location: false },
  });
  const [feed] = await me.json("GET", "/api/feeds");
  const response = await me.send("GET", "/api/export");
  expect(response.headers.get("cache-control")).toBe("no-store");
  const exported = await response.json();
  expect(exported.rules[0].copies).toHaveLength(1);

  // Another server, with another key, where the account was connected again meanwhile.
  const config = loadConfig(
    testConfig(google.url, {
      SECRET_KEY: Buffer.alloc(32, 9).toString("base64"),
    }),
  );
  const elsewhere = {
    config,
    db: openDatabase(":memory:"),
    vault: await Vault.create(config.secretKey),
  };
  const moved = createApp(elsewhere, new Synchronizer(elsewhere));
  const there = await signedIn("71", "me@example.com", moved);
  await there.visit("/auth/google");
  expect((await there.send("POST", "/api/import", exported)).status).toBe(200);
  expect(await there.json("GET", "/api/export")).toEqual(exported);
  expect((await there.json("GET", "/api/me")).settings.theme).toBe("dark");
  expect((await there.json("GET", "/api/feeds"))[0].url).toBe(feed.url);
  // The login works with the new key, and the copy made before is known.
  expect(await there.json("POST", `/api/rules/${id}/sync`, {})).toMatchObject({
    status: "done",
    created: 0,
  });
  expect(google.live("work")).toHaveLength(1);

  // On the same server, the data belongs to someone else.
  const other = await signedIn("72", "other@example.com");
  await other.visit("/auth/google");
  const before = await other.json("GET", "/api/export");
  expect(await other.json("POST", "/api/import", exported)).toMatchObject({
    code: "importConflict",
  });
  expect(
    await other.json("POST", "/api/import", { ...exported, version: 2 }),
  ).toMatchObject({ code: "importInvalid" });
  expect(
    await other.json("POST", "/api/import", {
      ...exported,
      rules: [
        {
          ...exported.rules[0],
          copies: [],
          config: { ...exported.rules[0].config, sources: ["unknown"] },
        },
      ],
    }),
  ).toMatchObject({ code: "importInvalid" });
  expect(await other.json("GET", "/api/export")).toEqual(before);
});

test("Google calendars keep Google's color, feed calendars get the one chosen", async () => {
  google.reset(["primary", "work"]);
  const feed = Bun.serve({
    port: 0,
    fetch: () => new Response("BEGIN:VCALENDAR\nVERSION:2.0\nEND:VCALENDAR\n"),
  });
  const me = await signedIn("71", "me@example.com");
  await me.visit("/auth/google");
  await me.json("POST", "/api/accounts/feed", {
    name: "Work",
    url: `http://localhost:${feed.port}/feed.ics`,
  });
  const accounts = async () =>
    (await me.json("GET", "/api/accounts")) as {
      id: string;
      provider: string;
      calendars: { id: string; name: string; color: string | null }[];
    }[];
  const of = async (provider: string) =>
    present(
      (await accounts()).find((account) => account.provider === provider),
    );
  expect(
    (await of("google")).calendars.map((calendar) => calendar.color),
  ).toEqual(["#9fc6e7", "#cd74e6"]);
  const ics = await of("ics");
  const calendar = present(ics.calendars[0]);
  expect(calendar.color).toBeNull();

  const choose = (id: string, color: string, user = me) =>
    user.send("PUT", `/api/calendars/${id}/color`, { color });
  expect((await choose(calendar.id, "#e67c73")).status).toBe(200);
  expect((await of("ics")).calendars[0]?.color).toBe("#e67c73");
  // A refresh reads the feed again, which has no color of its own.
  await me.json("POST", `/api/accounts/${ics.id}/refresh`, {});
  expect((await of("ics")).calendars[0]?.color).toBe("#e67c73");

  expect((await choose(calendar.id, "red")).status).toBe(422);
  // Google's colors are changed at Google.
  expect(
    (await choose(present((await of("google")).calendars[0]).id, "#e67c73"))
      .status,
  ).toBe(422);
  const other = await signedIn("72", "other@example.com");
  expect((await choose(calendar.id, "#3f51b5", other)).status).toBe(422);
  expect((await of("ics")).calendars[0]?.color).toBe("#e67c73");
  feed.stop(true);
});

test("a feed combines calendars behind a secret link", async () => {
  const me = await signedIn("1", "me@example.com");
  await me.visit("/auth/google");
  const accounts: {
    id: string;
    provider: string;
    calendars: { id: string; name: string }[];
  }[] = await me.json("GET", "/api/accounts");
  const account = accounts.find(({ provider }) => provider === "google");
  const ids = account?.calendars.map(({ id }) => id) ?? [];
  google.add("primary", "Swimming, pool 2", { description: "secret" });
  google.add("work", "Standup", {});
  google.add("work", "Lunch", {});
  google.add("work", "Holiday", {
    start: { date: "2026-12-24" },
    end: { date: "2026-12-25" },
  });
  await me.json("POST", `/api/accounts/${account?.id}/refresh`, {});

  const { name, timeZone, otherwise, appearance } = rule();
  const { title: _, ...rest } = appearance;
  const config = {
    name,
    timeZone,
    otherwise,
    sources: ids,
    filters: [
      {
        action: "exclude",
        match: "all",
        conditions: [{ field: "title", op: "regex", value: "^lunch" }],
      },
    ],
    appearance: {
      title: "{calendar_name}: {event_name}",
      description: rest.description,
      location: rest.location,
    },
  };
  const { id } = await me.json("POST", "/api/feeds", config);
  const link = async () =>
    (await me.json("GET", "/api/feeds"))[0].url.replace(ORIGIN, "");
  const first = await link();

  // Subscribers have no session.
  const subscriber = browser();
  const response = await subscriber.send("GET", first);
  expect(response.headers.get("content-type")).toContain("text/calendar");
  const text = await response.text();
  const range = [
    new Date(Date.now() - 1e9),
    new Date(Date.now() + 1e10),
  ] as const;
  const titles = parseFeed(text, ...range).map((event) => event.title);
  expect(titles).toContain("primary: Swimming, pool 2");
  expect(titles).toContain("work: Standup");
  expect(titles).not.toContain("work: Lunch");
  expect(text).toContain("DTSTART;VALUE=DATE:20261224");
  expect(text).not.toContain("secret");

  // A calendar that cannot be read now still gives its last complete read. Saving skips the feed's cache.
  await me.send("PUT", `/api/feeds/${id}`, config);
  google.state.intercept = () => new Response(null, { status: 404 });
  await eventCache(services).refreshAll();
  const stale = await subscriber.send("GET", first);
  expect(stale.status).toBe(200);
  expect(await stale.text()).toContain("SUMMARY:work: Standup");
  // One that was never read completely is an error, not a shorter feed.
  for (const calendar of ids) eventCache(services).forget(calendar);
  await me.send("PUT", `/api/feeds/${id}`, config);
  expect((await subscriber.send("GET", first)).status).toBe(503);
  google.state.intercept = null;
  await eventCache(services).refreshAll();
  await me.send("PUT", `/api/feeds/${id}`, config);
  expect((await subscriber.send("GET", first)).status).toBe(200);

  const other = await signedIn("2", "other@example.com");
  expect(await other.json("GET", "/api/feeds")).toEqual([]);
  expect((await other.send("POST", "/api/feeds", config)).status).toBe(422);
  expect((await other.send("DELETE", `/api/feeds/${id}`)).status).toBe(422);
  expect((await subscriber.send("GET", "/api/feeds")).status).toBe(401);

  expect(
    (await me.json("DELETE", `/api/accounts/${account?.id}`)).message,
  ).toContain("still uses");
  expect(
    (
      await me.json("POST", "/api/accounts/feed", {
        name: "Loop",
        url: ORIGIN + first,
      })
    ).message,
  ).toContain("own feeds");

  await me.send("POST", `/api/feeds/${id}/new-link`);
  expect((await subscriber.send("GET", first)).status).toBe(404);
  const second = await link();
  expect((await subscriber.send("GET", second)).status).toBe(200);
  await me.send("DELETE", `/api/feeds/${id}`);
  expect((await subscriber.send("GET", second)).status).toBe(404);
});

describe("the event cache", () => {
  const day = 86_400_000;
  const week = (offset: number) =>
    `/api/events?${new URLSearchParams({
      from: new Date(Date.now() + offset * 7 * day).toISOString(),
      to: new Date(Date.now() + (offset + 1) * 7 * day).toISOString(),
    })}`;
  const titles = async (
    user: Awaited<ReturnType<typeof signedIn>>,
    offset = 0,
  ) =>
    ((await user.json("GET", week(offset))).events as { title: string }[]).map(
      (event) => event.title,
    );
  /** Counts the reads of events at the stand-in Google. */
  function countReads() {
    const reads = { count: 0 };
    google.state.intercept = (method, path) => {
      if (method === "GET" && path.endsWith("/events")) reads.count++;
      return null;
    };
    return reads;
  }

  test("moving through the calendar reads nothing more after the first time", async () => {
    google.reset(["primary", "work"]);
    google.add("primary", "Soon", { hours: 2 });
    google.add("primary", "Later", { hours: 24 * 20 });
    const me = await signedIn("61", "me@example.com");
    await me.visit("/auth/google");
    const reads = countReads();
    expect(await titles(me)).toContain("Soon");
    const first = reads.count;
    expect(await titles(me, 2)).toContain("Later");
    expect(await titles(me, -3)).toEqual([]);
    expect(await titles(me, 30)).toEqual([]);
    expect(reads.count).toBe(first);
    google.state.intercept = null;
  });

  test("a sync brings its sources up to date, a refresh all calendars", async () => {
    google.reset(["primary", "work"]);
    const me = await signedIn("62", "me@example.com");
    await me.visit("/auth/google");
    const [account] = await me.json("GET", "/api/accounts");
    const idOf = (name: string) =>
      account.calendars.find(
        (calendar: { name: string }) => calendar.name === name,
      ).id;
    expect(await titles(me)).toEqual([]);

    google.add("primary", "New in the source", { hours: 3 });
    google.add("work", "New elsewhere", { hours: 4 });
    expect(await titles(me)).toEqual([]);
    const { id } = await me.json(
      "POST",
      "/api/rules",
      rule({ sources: [idOf("primary")], destinations: [idOf("work")] }),
    );
    await me.json("POST", `/api/rules/${id}/sync`, {});
    expect(await titles(me)).toEqual(["New in the source"]);

    await eventCache(services).refreshAll();
    expect((await titles(me)).sort()).toEqual([
      "New elsewhere",
      "New in the source",
    ]);
    await me.send("DELETE", `/api/rules/${id}`);
  });

  test("an account's Refresh also reads its events again", async () => {
    google.reset(["primary", "work"]);
    const me = await signedIn("63", "me@example.com");
    await me.visit("/auth/google");
    const [account] = await me.json("GET", "/api/accounts");
    expect(await titles(me)).toEqual([]);
    google.add("primary", "Added", { hours: 5 });
    await me.json("POST", `/api/accounts/${account.id}/refresh`, {});
    expect(await titles(me)).toEqual(["Added"]);
  });

  test("a failed refresh keeps the events and reports the problem", async () => {
    google.reset(["primary", "work"]);
    google.add("primary", "Kept", { hours: 6 });
    const me = await signedIn("64", "me@example.com");
    await me.visit("/auth/google");
    expect(await titles(me)).toEqual(["Kept"]);
    google.state.intercept = (method, path) =>
      // Refused rather than an outage, which the adapter would retry for a while.
      method === "GET" && path.endsWith("/events")
        ? new Response(null, { status: 403 })
        : null;
    await eventCache(services).refreshAll();
    const view = await me.json("GET", week(0));
    expect(view.events.map((event: { title: string }) => event.title)).toEqual([
      "Kept",
    ]);
    expect(view.problems.length).toBeGreaterThan(0);
    google.state.intercept = null;
    await eventCache(services).refreshAll();
    expect((await me.json("GET", week(0))).problems).toEqual([]);
  });
});
