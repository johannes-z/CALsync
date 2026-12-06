import { SQLiteError } from "bun:sqlite";
import { Value } from "@sinclair/typebox/value";
import { Elysia, type Static, t } from "elysia";
import { problemBody } from "../problems.ts";
import { forgetAccessToken, type Services } from "./accounts.ts";
import { findUser } from "./auth.ts";
import { eventCache } from "./cache.ts";
import { sha256 } from "./crypto.ts";
import { SyncError } from "./event.ts";
import { forgetRenderedFeed } from "./feed.ts";
import { configProblem, FeedConfig, RuleConfig } from "./rule.ts";
import { readSettings, Settings } from "./settings.ts";
import type { Synchronizer } from "./sync.ts";

/** Everything a user has, with logins in plain text, so that another server with another key can use them. */
const Export = t.Object({
  format: t.Literal("calsync"),
  version: t.Literal(1),
  settings: Settings,
  accounts: t.Array(
    t.Object({
      id: t.String(),
      provider: t.Union([t.Literal("google"), t.Literal("ics")]),
      externalId: t.String(),
      name: t.String(),
      credentials: t.String(),
      calendars: t.Array(
        t.Object({
          id: t.String(),
          externalId: t.String(),
          name: t.String(),
          color: t.Nullable(t.String()),
          writable: t.Boolean(),
        }),
      ),
    }),
  ),
  rules: t.Array(
    t.Object({
      id: t.String(),
      config: RuleConfig,
      cleanup: t.Nullable(
        t.Union([t.Literal("removed"), t.Literal("copies"), t.Literal("rule")]),
      ),
      // Without them, rules would copy every event again next to the copies already there.
      copies: t.Array(
        t.Object({
          calendarId: t.String(),
          sourceId: t.String(),
          sourceKey: t.String(),
          eventId: t.String(),
          uid: t.String(),
          hash: t.String(),
          endsAt: t.Integer(),
        }),
      ),
    }),
  ),
  feeds: t.Array(
    t.Object({
      id: t.String(),
      config: FeedConfig,
      /** Kept, so that subscribed calendar apps keep working when the address stays the same. */
      token: t.String(),
    }),
  ),
});
type Export = Static<typeof Export>;

const invalid = () => new SyncError("failed", "importInvalid");

/** The schema cannot know whether the parts fit together. */
function checkExport(data: Export) {
  const calendars = new Map(
    data.accounts.flatMap((account) =>
      account.calendars.map((calendar) => [calendar.id, calendar] as const),
    ),
  );
  const known = (ids: string[]) => ids.every((id) => calendars.has(id));
  for (const { config, copies } of data.rules)
    if (
      !known([...config.sources, ...config.destinations]) ||
      !config.destinations.every((id) => calendars.get(id)?.writable) ||
      !known(copies.map((copy) => copy.calendarId)) ||
      configProblem(config)
    )
      throw invalid();
  for (const { config } of data.feeds)
    if (!known(config.sources) || configProblem(config)) throw invalid();
}

export function transferRoutes(services: Services, synchronizer: Synchronizer) {
  const { db, vault } = services;

  async function exportOf(userId: string): Promise<Export> {
    const accounts = db
      .query<
        {
          id: string;
          provider: "google" | "ics";
          externalId: string;
          name: string;
          credentials: string;
        },
        { userId: string }
      >(
        "SELECT id, provider, external_id AS externalId, name, credentials FROM accounts WHERE user_id = $userId",
      )
      .all({ userId });
    const calendars = db.query<
      {
        id: string;
        externalId: string;
        name: string;
        color: string | null;
        writable: number;
      },
      { accountId: string }
    >(
      "SELECT id, external_id AS externalId, name, color, writable FROM calendars WHERE account_id = $accountId",
    );
    const copies = db.query<
      Export["rules"][number]["copies"][number],
      { ruleId: string }
    >(
      `
      SELECT calendar_id AS calendarId, source_id AS sourceId, source_key AS sourceKey,
        event_id AS eventId, uid, hash, ends_at AS endsAt
      FROM copies WHERE rule_id = $ruleId`,
    );
    const user = db
      .query<{ settings: string }, { userId: string }>(
        "SELECT settings FROM users WHERE id = $userId",
      )
      .get({ userId });
    return {
      format: "calsync",
      version: 1,
      settings: readSettings(user?.settings ?? "{}"),
      accounts: await Promise.all(
        accounts.map(async (account) => ({
          ...account,
          credentials: await vault.open(account.credentials),
          calendars: calendars
            .all({ accountId: account.id })
            .map((calendar) => ({
              ...calendar,
              writable: calendar.writable === 1,
            })),
        })),
      ),
      rules: db
        .query<
          {
            id: string;
            config: string;
            cleanup: Export["rules"][number]["cleanup"];
          },
          { userId: string }
        >("SELECT id, config, cleanup FROM rules WHERE user_id = $userId")
        .all({ userId })
        .map((rule) => ({
          id: rule.id,
          config: JSON.parse(rule.config) as RuleConfig,
          cleanup: rule.cleanup,
          copies: copies.all({ ruleId: rule.id }),
        })),
      feeds: await Promise.all(
        db
          .query<
            { id: string; config: string; token: string },
            { userId: string }
          >("SELECT id, config, token FROM feeds WHERE user_id = $userId")
          .all({ userId })
          .map(async (feed) => ({
            id: feed.id,
            config: JSON.parse(feed.config) as FeedConfig,
            token: await vault.open(feed.token),
          })),
      ),
    };
  }

  /** Replaces everything the user has. Copies made by the replaced rules stay in their calendars. */
  async function importInto(userId: string, data: Export) {
    checkExport(data);
    const accounts = await Promise.all(
      data.accounts.map(async (account) => ({
        ...account,
        credentials: await vault.seal(account.credentials),
      })),
    );
    const feeds = await Promise.all(
      data.feeds.map(async (feed) => ({
        id: feed.id,
        config: JSON.stringify(feed.config),
        token: await vault.seal(feed.token),
        hash: sha256(feed.token),
      })),
    );
    const owned = (sql: string) =>
      db
        .query<{ id: string }, { userId: string }>(sql)
        .all({ userId })
        .map(({ id }) => id);
    const replaced = {
      accounts: owned("SELECT id FROM accounts WHERE user_id = $userId"),
      calendars: owned(
        "SELECT calendars.id FROM calendars JOIN accounts ON accounts.id = account_id WHERE user_id = $userId",
      ),
      feeds: owned("SELECT id FROM feeds WHERE user_id = $userId"),
    };
    const insertAccount = db.query(`
      INSERT INTO accounts (id, user_id, provider, external_id, name, credentials)
      VALUES ($id, $userId, $provider, $externalId, $name, $credentials)`);
    const insertCalendar = db.query(`
      INSERT INTO calendars (id, account_id, external_id, name, color, writable)
      VALUES ($id, $accountId, $externalId, $name, $color, $writable)`);
    const insertRule = db.query(`
      INSERT INTO rules (id, user_id, config, next_run_at, cleanup)
      VALUES ($id, $userId, $config, 0, $cleanup)`);
    const insertCopy = db.query(`
      INSERT INTO copies (rule_id, calendar_id, source_id, source_key, event_id, uid, hash, ends_at)
      VALUES ($ruleId, $calendarId, $sourceId, $sourceKey, $eventId, $uid, $hash, $endsAt)`);
    const insertFeed = db.query(`
      INSERT INTO feeds (id, user_id, config, token, token_hash)
      VALUES ($id, $userId, $config, $token, $hash)`);
    // Nothing may await between here and the transaction, so that no sync writes to a deleted rule.
    // shortcut: waits for every user's syncs, wait only for this user's once many people share a server.
    await synchronizer.idle();
    try {
      db.transaction(() => {
        for (const table of ["rules", "feeds", "accounts"])
          db.query(`DELETE FROM ${table} WHERE user_id = $userId`).run({
            userId,
          });
        db.query(
          "UPDATE users SET settings = $settings WHERE id = $userId",
        ).run({ userId, settings: JSON.stringify(data.settings) });
        for (const { calendars, ...account } of accounts) {
          insertAccount.run({ ...account, userId });
          for (const calendar of calendars)
            insertCalendar.run({
              ...calendar,
              accountId: account.id,
              writable: Number(calendar.writable),
            });
        }
        for (const rule of data.rules) {
          insertRule.run({
            id: rule.id,
            userId,
            config: JSON.stringify(rule.config),
            cleanup: rule.cleanup,
          });
          for (const copy of rule.copies)
            insertCopy.run({ ...copy, ruleId: rule.id });
        }
        for (const feed of feeds) insertFeed.run({ ...feed, userId });
      })();
    } catch (error) {
      // The IDs are kept, so this is data another user on this server already has.
      if (
        error instanceof SQLiteError &&
        error.code?.startsWith("SQLITE_CONSTRAINT")
      )
        throw new SyncError("failed", "importConflict");
      throw error;
    }
    for (const id of replaced.accounts) forgetAccessToken(id);
    for (const id of replaced.calendars) eventCache(services).forget(id);
    for (const id of replaced.feeds) forgetRenderedFeed(id);
  }

  return new Elysia()
    .resolve(({ cookie, status }) => {
      const user = findUser(services, cookie.session?.value);
      return user ? { user } : status(401, problemBody("signIn"));
    })
    .get("/export", async ({ user, set }) => {
      // Holds logins.
      set.headers["cache-control"] = "no-store";
      return exportOf(user.id);
    })
    .post(
      "/import",
      async ({ user, body }) => {
        // Checked here rather than by the route, so that any unfitting file gets the same explanation.
        if (!Value.Check(Export, body)) throw invalid();
        await importInto(user.id, body);
        return { ok: true };
      },
      { body: t.Unknown() },
    );
}
