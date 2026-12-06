import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  test,
} from "bun:test";
import type { Services } from "../src/server/accounts.ts";
import type { Connection } from "../src/server/event.ts";
import { loadConfig } from "../src/server/config.ts";
import { Vault } from "../src/server/crypto.ts";
import { openDatabase } from "../src/server/db.ts";
import { connectGoogle } from "../src/server/google.ts";
import type { RuleConfig } from "../src/server/rule.ts";
import { Synchronizer } from "../src/server/sync.ts";
import { type FakeGoogle, startFakeGoogle } from "./fake-google.ts";
import { event, rule, testConfig } from "./helpers.ts";

let google: FakeGoogle;
let services: Services;
let synchronizer: Synchronizer;
const openGoogle = async () =>
  connectGoogle({ api: google.url, token: async () => "token", retryDelay: 1 });

const log = console.log;
beforeAll(() => void (console.log = () => {}));
afterAll(() => void (console.log = log));

beforeEach(async () => {
  google = await startFakeGoogle();
  const config = loadConfig(testConfig(google.url));
  const db = openDatabase(":memory:");
  services = { config, db, vault: await Vault.create(config.secretKey) };
  db.run(`
    INSERT INTO users (id, issuer, subject, email, name) VALUES ('user', 'issuer', '1', 'me@example.com', 'Me');
    INSERT INTO accounts VALUES ('account', 'user', 'google', '1', 'me', '', NULL);
    INSERT INTO calendars VALUES ('source', 'account', 'primary', 'Private', NULL, 1);
    INSERT INTO calendars VALUES ('destination', 'account', 'work', 'Work', NULL, 1);
  `);
  saveRule(rule());
  synchronizer = new Synchronizer(services, openGoogle);
});
afterEach(() => google.stop());

function saveRule(config: RuleConfig) {
  services.db
    .query(
      "INSERT INTO rules VALUES ('rule', 'user', $config, 0, 0, NULL) ON CONFLICT (id) DO UPDATE SET config = excluded.config",
    )
    .run({ config: JSON.stringify(config) });
}
const titles = () =>
  google
    .live("work")
    .map(({ summary }) => summary)
    .sort();
const addMany = (count: number) => {
  for (let i = 0; i < count; i++) google.add("primary", `event${i}`, {});
};

test("copies events, and a second sync changes nothing", async () => {
  addMany(8);
  expect(await synchronizer.sync("rule")).toMatchObject({
    status: "done",
    created: 8,
  });
  const { writes } = google.state;
  expect(await synchronizer.sync("rule")).toMatchObject({
    status: "done",
    created: 0,
    updated: 0,
    deleted: 0,
  });
  expect(google.state.writes).toBe(writes);
  expect(google.live("work")).toHaveLength(8);
});

test("follows changes and deletions, and leaves other events alone", async () => {
  google.add("work", "mine", { summary: "Mine" });
  google.add("primary", "a", { summary: "A" });
  google.add("primary", "b", { summary: "B" });
  await synchronizer.sync("rule");
  google.add("primary", "a", { summary: "A2" });
  google.delete("primary", "b");
  expect(await synchronizer.sync("rule")).toMatchObject({
    created: 0,
    updated: 1,
    deleted: 1,
  });
  expect(titles()).toEqual(["A2", "Mine"]);
});

test("never duplicates an event whose creation was not confirmed", async () => {
  addMany(2);
  google.state.loseAnswer = () => new Response(null, { status: 503 });
  expect((await synchronizer.sync("rule")).status).toBe("failed");
  google.state.loseAnswer = null;
  expect((await synchronizer.sync("rule")).status).toBe("done");
  expect(google.live("work")).toHaveLength(2);
});

test("adopts existing copies after the database was restored from an old backup", async () => {
  addMany(3);
  await synchronizer.sync("rule");
  services.db.run("DELETE FROM copies");
  await synchronizer.sync("rule");
  expect(google.live("work")).toHaveLength(3);
});

test("a source that cannot be read deletes nothing", async () => {
  addMany(3);
  await synchronizer.sync("rule");
  const answers = [
    new Response(null, { status: 500 }),
    Response.json({}),
    new Response("<html>"),
    new Response(null, { status: 404 }),
  ];
  for (const answer of answers) {
    google.state.intercept = (_, path) =>
      path.startsWith("/calendars/primary") ? answer.clone() : null;
    expect((await synchronizer.sync("rule")).status).toBe("failed");
  }
  expect(google.live("work")).toHaveLength(3);
});

test("a mass deletion waits for confirmation of that many deletions", async () => {
  addMany(8);
  await synchronizer.sync("rule");
  for (let i = 0; i < 6; i++) google.delete("primary", `event${i}`);
  expect(await synchronizer.sync("rule")).toMatchObject({
    status: "blocked",
    pendingDeletes: 6,
  });
  expect(
    (await synchronizer.sync("rule", { confirmedDeletes: 5 })).status,
  ).toBe("blocked");
  expect(google.live("work")).toHaveLength(8);
  expect(
    await synchronizer.sync("rule", { confirmedDeletes: 6 }),
  ).toMatchObject({ status: "done", deleted: 6 });
});

test("copies of past events stay when the source drops them", async () => {
  addMany(1);
  await synchronizer.sync("rule");
  services.db.run("UPDATE copies SET ends_at = 1");
  google.delete("primary", "event0");
  expect(await synchronizer.sync("rule")).toMatchObject({
    status: "done",
    deleted: 0,
  });
  expect(google.live("work")).toHaveLength(1);
});

test("copies are never copied again, so opposite rules cannot loop", async () => {
  addMany(2);
  google.add("work", "own", {});
  await synchronizer.sync("rule");
  services.db
    .query("INSERT INTO rules VALUES ('back', 'user', $config, 0, 0, NULL)")
    .run({
      config: JSON.stringify(
        rule({ sources: ["destination"], destinations: ["source"] }),
      ),
    });
  expect((await synchronizer.sync("back")).created).toBe(1);
  expect((await synchronizer.sync("rule")).created).toBe(0);
  expect(google.live("primary")).toHaveLength(3);
});

test("copies that come back through an export without their mark are not copied again", async () => {
  // Like Google's iCal address of the destination: copies keep their UID, but lose the mark.
  const exportOfWork: Connection = {
    calendars: async () => [],
    events: async () =>
      google.live("work").map(({ iCalUID, start, end }) =>
        event({
          key: iCalUID,
          uid: iCalUID,
          start: new Date(start.dateTime ?? "").toISOString(),
          end: new Date(end.dateTime ?? "").toISOString(),
        }),
      ),
  };
  synchronizer = new Synchronizer(services, async (account) =>
    account.provider === "ics" ? exportOfWork : openGoogle(),
  );
  services.db.run(`
    INSERT INTO accounts VALUES ('export', 'user', 'ics', 'export', 'Work export', '', NULL);
    INSERT INTO calendars VALUES ('exported', 'export', 'feed', 'Work export', NULL, 0);
    INSERT INTO rules VALUES ('back', 'user', '${JSON.stringify(rule({ sources: ["exported"], destinations: ["source"] }))}', 0, 0, NULL);
  `);
  google.add("primary", "a", {});
  google.add("work", "own", {});
  await synchronizer.sync("rule");
  expect((await synchronizer.sync("back")).created).toBe(1);
  expect((await synchronizer.sync("rule")).created).toBe(0);
  expect((await synchronizer.sync("back")).created).toBe(0);
  expect(google.live("primary")).toHaveLength(2);
});

test("a copy the user deleted returns only after its source changes", async () => {
  google.add("primary", "a", { summary: "A" });
  await synchronizer.sync("rule");
  const copy = google.live("work")[0];
  if (copy) copy.status = "cancelled";
  await synchronizer.sync("rule");
  expect(titles()).toEqual([]);
  google.add("primary", "a", { summary: "A2" });
  await synchronizer.sync("rule");
  expect(titles()).toEqual(["A2"]);
});

test("does not touch an event that lost its mark", async () => {
  google.add("primary", "a", {});
  await synchronizer.sync("rule");
  const copy = google.live("work")[0];
  if (copy) copy.extendedProperties = {};
  google.delete("primary", "a");
  await synchronizer.sync("rule");
  expect(google.live("work")).toHaveLength(1);
});

test("one rejected event does not stop the others", async () => {
  google.add("primary", "bad", { summary: "REJECT" });
  google.add("primary", "good", { summary: "Good" });
  expect(await synchronizer.sync("rule")).toMatchObject({
    status: "failed",
    created: 1,
  });
  expect(titles()).toEqual(["Good"]);
});

test("an expired login is noted on the account and cleared once it works", async () => {
  const error = () =>
    services.db
      .query<{ problem: string | null }, []>("SELECT problem FROM accounts")
      .get()?.problem;
  google.state.intercept = () => new Response(null, { status: 401 });
  await synchronizer.sync("rule");
  expect(error()).toContain("googleLogin");
  google.state.intercept = null;
  await synchronizer.sync("rule");
  expect(error()).toBeNull();
});

test("simultaneous syncs of one rule run one after the other", async () => {
  addMany(4);
  await Promise.all([
    synchronizer.sync("rule"),
    synchronizer.sync("rule"),
    synchronizer.tick(),
  ]);
  expect(google.live("work")).toHaveLength(4);
});

test("runs due rules only, and waits longer after failures", async () => {
  const next = () =>
    services.db
      .query<{ next: number }, []>("SELECT next_run_at AS next FROM rules")
      .get()?.next ?? 0;
  google.state.intercept = () => new Response(null, { status: 404 });
  await synchronizer.tick();
  expect(next() - Date.now()).toBeGreaterThan(9 * 60_000);
  const runs = () =>
    services.db.query<{ n: number }, []>("SELECT count(*) AS n FROM runs").get()
      ?.n;
  await synchronizer.tick();
  expect(runs()).toBe(1);
  saveRule(rule({ enabled: false }));
  await synchronizer.tick(next());
  expect(runs()).toBe(1);
});

const ruleState = () =>
  services.db
    .query<{ cleanup: string | null; enabled: number }, []>(
      "SELECT cleanup, config ->> 'enabled' AS enabled FROM rules",
    )
    .get();

test("deleting a rule deletes everything it copied, also past events, and nothing else", async () => {
  google.add("work", "mine", { summary: "Mine" });
  addMany(8);
  await synchronizer.sync("rule");
  services.db.run("UPDATE copies SET ends_at = 1 WHERE rowid % 2");
  synchronizer.startCleanup("rule", "rule");
  await synchronizer.idle();
  expect(titles()).toEqual(["Mine"]);
  expect(google.live("primary")).toHaveLength(8);
  expect(ruleState()).toBeNull();
});

test("an interrupted cleanup continues after a restart and copies nothing new", async () => {
  addMany(6);
  await synchronizer.sync("rule");
  let deletions = 0;
  google.state.intercept = (method) =>
    method === "DELETE" && ++deletions > 2
      ? new Response(null, { status: 403 })
      : null;
  synchronizer.startCleanup("rule", "rule");
  await synchronizer.idle();
  expect(google.live("work")).toHaveLength(4);
  expect(ruleState()).toEqual({ cleanup: "rule", enabled: 0 });

  google.state.intercept = null;
  addMany(9);
  const restarted = new Synchronizer(services, async () =>
    connectGoogle({
      api: google.url,
      token: async () => "token",
      retryDelay: 1,
    }),
  );
  await restarted.tick(Date.now() + 86_400_000);
  expect(google.live("work")).toHaveLength(0);
  expect(ruleState()).toBeNull();
});

test("copies can be deleted at any time, which pauses the rule", async () => {
  addMany(6);
  // Requested while a sync is still creating copies.
  const sync = synchronizer.sync("rule");
  synchronizer.startCleanup("rule", "copies");
  await sync;
  await synchronizer.idle();
  await synchronizer.tick(Date.now() + 86_400_000);
  expect(google.live("work")).toHaveLength(0);
  expect(ruleState()).toEqual({ cleanup: null, enabled: 0 });
});

test("removing one source deletes exactly its copies, without confirmation", async () => {
  services.db.run(
    "INSERT INTO calendars VALUES ('second', 'account', 'other', 'Other', NULL, 1)",
  );
  google.addCalendar("other");
  addMany(7);
  google.add("other", "stays", { summary: "Stays" });
  saveRule(rule({ sources: ["source", "second"] }));
  await synchronizer.sync("rule");
  expect(google.live("work")).toHaveLength(8);
  saveRule(rule({ sources: ["second"] }));
  expect(await synchronizer.sync("rule")).toMatchObject({
    status: "done",
    deleted: 7,
  });
  expect(titles()).toEqual(["Stays"]);
});

test("the first sync includes the last 30 days", async () => {
  google.add("primary", "recent", { hours: -24 * 29 });
  google.add("primary", "old", { hours: -24 * 32 });
  await synchronizer.sync("rule");
  expect(titles()).toEqual(["recent"]);
  // Afterwards it stays, also when the source drops it.
  google.delete("primary", "recent");
  await synchronizer.sync("rule");
  expect(titles()).toEqual(["recent"]);
});
