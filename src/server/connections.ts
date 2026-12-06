import * as oidc from "openid-client";
import type { Account, Calendar, Services } from "./accounts.ts";
import type { Config } from "./config.ts";
import { type Connection, SyncError } from "./event.ts";
import { connectGoogle } from "./google.ts";
import { connectFeed } from "./ics.ts";
import { discover } from "./oidc.ts";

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

export const findCalendarSql = `
  SELECT calendars.id, account_id AS accountId, calendars.external_id AS externalId, calendars.name, writable,
    CASE provider WHEN 'google' THEN accounts.name ELSE '' END AS email
  FROM calendars JOIN accounts ON accounts.id = account_id
  WHERE calendars.id = $id`;

export type Connect = (account: Account) => Promise<Connection>;

/** Opens each account at most once, and notes on the account whether it works. */
export function connections(
  services: Services,
  open: Connect = (account) => connect(services, account),
) {
  const { db } = services;
  const opened = new Map<string, Promise<Connection>>();
  const setProblem = db.query(
    "UPDATE accounts SET problem = $problem WHERE id = $id",
  );
  const isOwnCopy = db.query<{ found: 1 }, { accountId: string; uid: string }>(`
    SELECT 1 AS found FROM copies
    JOIN rules ON rules.id = copies.rule_id
    JOIN accounts ON accounts.user_id = rules.user_id
    WHERE accounts.id = $accountId AND copies.uid = $uid AND copies.hash != ''`);
  return {
    /** Leaves out the user's copies, also those that come back through a feed without their mark. */
    events(calendarId: string, from: Date, to: Date) {
      return this.use(calendarId, async (connection, calendar) =>
        (await connection.events(calendar.externalId, from, to))
          .filter(
            ({ uid }) => !isOwnCopy.get({ accountId: calendar.accountId, uid }),
          )
          .map((event) => ({ event, calendar })),
      );
    },

    async use<T>(
      calendarId: string,
      action: (connection: Connection, calendar: Calendar) => Promise<T>,
    ): Promise<T> {
      const calendar = db
        .query<Calendar, { id: string }>(findCalendarSql)
        .get({ id: calendarId });
      const account =
        calendar &&
        db
          .query<Account, { id: string }>(
            "SELECT * FROM accounts WHERE id = $id",
          )
          .get({ id: calendar.accountId });
      if (!account) throw new SyncError("failed", "calendarMissing");
      let connection = opened.get(account.id);
      if (!connection) opened.set(account.id, (connection = open(account)));
      try {
        const result = await action(await connection, calendar);
        if (account.problem) setProblem.run({ id: account.id, problem: null });
        return result;
      } catch (error) {
        if (error instanceof SyncError && error.kind === "reauth") {
          setProblem.run({
            id: account.id,
            problem: JSON.stringify(error.problem),
          });
        }
        throw error;
      }
    },
  };
}

/** Reads every source completely, or throws. A partial result must never reach the planner. */
export async function readSources(
  accounts: ReturnType<typeof connections>,
  sources: string[],
  from: Date,
  to: Date,
) {
  const lists = await Promise.all(
    sources.map((id) => accounts.events(id, from, to)),
  );
  return lists.flat();
}
