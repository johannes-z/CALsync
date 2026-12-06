import type { Database } from "bun:sqlite";
import type { Config } from "./config.ts";
import type { Vault } from "./crypto.ts";
import { eventCache } from "./cache.ts";
import { connect } from "./connections.ts";
import { calendarsUsedBy, type FeedConfig, type RuleConfig } from "./rule.ts";

export interface Services {
  db: Database;
  vault: Vault;
  config: Config;
}

export interface Account {
  id: string;
  provider: "google" | "ics";
  name: string;
  credentials: string;
  /** JSON of a Problem. */
  problem: string | null;
}

export interface Calendar {
  id: string;
  accountId: string;
  externalId: string;
  name: string;
  writable: number;
  /** The Google account's address. Empty for feeds, which have none. */
  email: string;
}

/** A vanished calendar is kept while a rule, feed or recorded copy uses it, for cleaning up. */
export async function refreshCalendars(
  services: Services,
  account: Account,
): Promise<void> {
  const calendars = await (await connect(services, account)).calendars();
  const upsert = services.db.query(`
    INSERT INTO calendars (id, account_id, external_id, name, color, writable)
    VALUES ($id, $accountId, $externalId, $name, $color, $writable)
    ON CONFLICT (account_id, external_id)
    DO UPDATE SET name = excluded.name, writable = excluded.writable,
      -- Feeds have no color of their own, so the one chosen in the app stays.
      color = COALESCE(excluded.color, color)`);
  const { db } = services;
  db.transaction(() => {
    for (const calendar of calendars) {
      upsert.run({
        ...calendar,
        writable: Number(calendar.writable),
        id: crypto.randomUUID(),
        accountId: account.id,
      });
    }
    const configs = db
      .query<{ config: string }, { id: string }>(
        `
        SELECT config FROM rules WHERE user_id = (SELECT user_id FROM accounts WHERE id = $id)
        UNION ALL
        SELECT config FROM feeds WHERE user_id = (SELECT user_id FROM accounts WHERE id = $id)`,
      )
      .all({ id: account.id })
      .map((row) => JSON.parse(row.config) as FeedConfig | RuleConfig);
    const used = new Set(configs.flatMap(calendarsUsedBy));
    const present = new Set(calendars.map((calendar) => calendar.externalId));
    const stored = db
      .query<{ id: string; externalId: string }, { id: string }>(
        `
        SELECT id, external_id AS externalId FROM calendars
        WHERE account_id = $id
          AND NOT EXISTS (SELECT 1 FROM copies WHERE calendar_id = calendars.id OR source_id = calendars.id)`,
      )
      .all({ id: account.id });
    const remove = db.query("DELETE FROM calendars WHERE id = $id");
    for (const calendar of stored)
      if (!present.has(calendar.externalId) && !used.has(calendar.id)) {
        remove.run({ id: calendar.id });
        eventCache(services).forget(calendar.id);
      }
  })();
  // Refreshing is also how people bring the calendar view up to date at once.
  const ids = db
    .query<{ id: string }, { id: string }>(
      "SELECT id FROM calendars WHERE account_id = $id",
    )
    .all({ id: account.id });
  await Promise.all(ids.map(({ id }) => eventCache(services).refresh(id)));
}
