import type { Database } from "bun:sqlite";
import * as oidc from "openid-client";
import type { Config } from "./config.ts";
import type { Vault } from "./crypto.ts";
import { type Connection, SyncError } from "./event.ts";
import { connectGoogle } from "./google.ts";
import { connectFeed } from "./ics.ts";
import { eventCache } from "./cache.ts";
import { discover } from "./oidc.ts";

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
}

const accessTokens = new Map<string, { token: string; expires: number }>();

/** Must be called when an account's credentials change. */
export const forgetAccessToken = (accountId: string) =>
  accessTokens.delete(accountId);

export async function connect(
  { vault, config }: Pick<Services, "vault" | "config">,
  account: Account,
): Promise<Connection> {
  const secret = await vault.open(account.credentials);
  if (account.provider === "ics")
    return connectFeed(secret, account.name, config.allowPrivateFeeds);
  return connectGoogle({
    api: config.google.api,
    token: async (renew) => {
      const cached = accessTokens.get(account.id);
      if (!renew && cached && cached.expires > Date.now()) return cached.token;
      const fresh = await refreshGoogle(config, secret);
      accessTokens.set(account.id, fresh);
      return fresh.token;
    },
  });
}

async function refreshGoogle(config: Config, refreshToken: string) {
  try {
    const tokens = await oidc.refreshTokenGrant(
      await discover(config.google),
      refreshToken,
    );
    const lifetime = (tokens.expires_in ?? 3600) - 60;
    return {
      token: tokens.access_token,
      expires: Date.now() + lifetime * 1000,
    };
  } catch (error) {
    if (
      error instanceof oidc.ResponseBodyError &&
      error.error === "invalid_grant"
    ) {
      throw new SyncError("reauth", "googleLogin");
    }
    throw new SyncError("failed", "googleSignIn");
  }
}

/**
 * Reads the account's calendar list and stores it. A calendar that disappeared is dropped,
 * unless a rule or feed uses it or copies are recorded for it: those still need it to be cleaned up.
 */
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
      .map(
        (row) =>
          JSON.parse(row.config) as {
            sources: string[];
            destinations?: string[];
          },
      );
    const used = new Set(
      configs.flatMap((config) => [
        ...config.sources,
        ...(config.destinations ?? []),
      ]),
    );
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
