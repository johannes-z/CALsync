import { Elysia, t } from "elysia";
import {
  type Account,
  connect,
  refreshCalendars,
  type Services,
} from "./accounts.ts";
import { type Problem, problemBody } from "../problems.ts";
import { authRoutes, findUser } from "./auth.ts";
import { sha256 } from "./crypto.ts";
import { errorType, SyncError } from "./event.ts";
import { feedRoutes, publicFeedRoute } from "./feed.ts";
import { configProblem, FeedConfig, RuleConfig } from "./rule.ts";
import { preview, viewEvents } from "./read.ts";
import { readSettings, Settings } from "./settings.ts";
import type { Synchronizer } from "./sync.ts";
import { transferRoutes } from "./transfer.ts";

interface RunRow {
  id: number;
  ruleId: string;
  startedAt: number;
  finishedAt: number | null;
  status: "running" | "done" | "failed" | "blocked";
  created: number;
  updated: number;
  deleted: number;
  excluded: number;
  pendingDeletes: number;
  /** JSON of a Problem. */
  problem: string | null;
}

interface CalendarRow {
  id: string;
  accountId: string;
  name: string;
  color: string | null;
  writable: number;
}

interface RuleRow {
  id: string;
  config: string;
  nextRunAt: number;
  /** Set while copied events are being deleted. */
  cleanup: "removed" | "copies" | "rule" | null;
}

const RUN_COLUMNS = `
  id, rule_id AS ruleId, started_at AS startedAt, finished_at AS finishedAt, status,
  created, updated, deleted, excluded, pending_deletes AS pendingDeletes, problem`;

const parseProblem = (json: string | null) =>
  json === null ? null : (JSON.parse(json) as Problem);
const toRun = (run: RunRow) => ({
  ...run,
  problem: parseProblem(run.problem),
});

const notFound = () => new SyncError("failed", "notFound");

export function createApp(services: Services, synchronizer: Synchronizer) {
  const { config, db, vault } = services;

  const calendarsOf = (userId: string) =>
    db
      .query<CalendarRow, { userId: string }>(
        `
        SELECT calendars.id, account_id AS accountId, calendars.name, color, writable
        FROM calendars JOIN accounts ON accounts.id = account_id
        WHERE user_id = $userId ORDER BY calendars.name`,
      )
      .all({ userId });

  const accountOf = (userId: string, id: string) => {
    const account = db
      .query<Account, { userId: string; id: string }>(
        "SELECT * FROM accounts WHERE id = $id AND user_id = $userId",
      )
      .get({ userId, id });
    if (!account) throw notFound();
    return account;
  };

  const rulesOf = (userId: string) =>
    db
      .query<RuleRow, { userId: string }>(
        "SELECT id, config, next_run_at AS nextRunAt, cleanup FROM rules WHERE user_id = $userId",
      )
      .all({ userId })
      .map((rule) => ({
        ...rule,
        config: JSON.parse(rule.config) as RuleConfig,
      }));

  const checkRuleOwner = (userId: string, id: string) => {
    if (!rulesOf(userId).some((rule) => rule.id === id)) throw notFound();
  };

  /** The schema cannot know which calendars belong to the user. */
  function checkConfig(userId: string, value: FeedConfig | RuleConfig) {
    const destinations = "destinations" in value ? value.destinations : [];
    const calendars = new Map(
      calendarsOf(userId).map((calendar) => [calendar.id, calendar]),
    );
    if (![...value.sources, ...destinations].every((id) => calendars.has(id))) {
      throw new SyncError("failed", "calendarMissing");
    }
    if (!destinations.every((id) => calendars.get(id)?.writable)) {
      throw new SyncError("failed", "calendarReadOnly");
    }
    const problem = configProblem(value);
    if (problem) throw new SyncError("failed", problem.code, problem.params);
  }

  const api = new Elysia({ prefix: "/api" })
    .get("/login-providers", () =>
      config.loginProviders.map(({ id, label }) => ({ id, label })),
    )
    .resolve(({ cookie, status }) => {
      const user = findUser(services, cookie.session?.value);
      return user ? { user } : status(401, problemBody("signIn"));
    })
    .get("/me", ({ user }) => ({
      id: user.id,
      email: user.email,
      name: user.name,
      settings: readSettings(
        db
          .query<{ settings: string }, { id: string }>(
            "SELECT settings FROM users WHERE id = $id",
          )
          .get({ id: user.id })?.settings ?? "{}",
      ),
    }))
    .put(
      "/settings",
      ({ user, body }) => {
        db.query("UPDATE users SET settings = $settings WHERE id = $id").run({
          id: user.id,
          settings: JSON.stringify(body),
        });
        return { ok: true };
      },
      { body: Settings },
    )
    .delete("/me", ({ user }) => {
      if (rulesOf(user.id).length) throw new SyncError("failed", "rulesLeft");
      db.query("DELETE FROM users WHERE id = $id").run({ id: user.id });
      return { ok: true };
    })

    .get(
      "/events",
      ({ user, query: { from, to } }) => {
        const days = (to.getTime() - from.getTime()) / 86_400_000;
        if (!(days > 0 && days <= 100))
          throw new SyncError("failed", "badRequest");
        const ids = calendarsOf(user.id).map(({ id }) => id);
        return viewEvents(services, ids, rulesOf(user.id), from, to);
      },
      { query: t.Object({ from: t.Date(), to: t.Date() }) },
    )
    .get("/accounts", ({ user }) => {
      const calendars = calendarsOf(user.id);
      return db
        .query<Omit<Account, "credentials">, { userId: string }>(
          "SELECT id, provider, name, problem FROM accounts WHERE user_id = $userId ORDER BY name",
        )
        .all({ userId: user.id })
        .map((account) => ({
          ...account,
          problem: parseProblem(account.problem),
          calendars: calendars
            .filter(({ accountId }) => accountId === account.id)
            .map(({ id, name, color, writable }) => ({
              id,
              name,
              color,
              writable: writable === 1,
            })),
        }));
    })
    .post(
      "/accounts/feed",
      async ({ user, body }) => {
        const account: Account = {
          id: crypto.randomUUID(),
          provider: "ics",
          name: body.name,
          credentials: await vault.seal(body.url),
          problem: null,
        };
        // A feed that contains itself could never finish loading.
        if (
          URL.canParse(body.url) &&
          new URL(body.url).host === new URL(config.publicUrl).host
        )
          throw new SyncError("failed", "feedOwn");
        // Reading it once shows whether the address works.
        await (
          await connect(services, account)
        ).events("feed", new Date(), new Date());
        const { changes } = db
          .query(
            `
            INSERT OR IGNORE INTO accounts (id, user_id, provider, external_id, name, credentials)
            VALUES ($id, $userId, 'ics', $externalId, $name, $credentials)`,
          )
          .run({
            id: account.id,
            userId: user.id,
            externalId: sha256(body.url),
            name: account.name,
            credentials: account.credentials,
          });
        if (!changes) throw new SyncError("failed", "feedExists");
        await refreshCalendars(services, account);
        return { id: account.id };
      },
      {
        body: t.Object({
          name: t.String({ minLength: 1, maxLength: 100 }),
          url: t.String({ minLength: 1, maxLength: 2000 }),
        }),
      },
    )
    /** Feeds have no color of their own. Google calendars keep Google's, changed there. */
    .put(
      "/calendars/:id/color",
      ({ user, params, body }) => {
        const { changes } = db
          .query(
            `
            UPDATE calendars SET color = $color
            WHERE id = $id AND account_id IN (
              SELECT id FROM accounts WHERE user_id = $userId AND provider = 'ics')`,
          )
          .run({ id: params.id, userId: user.id, color: body.color });
        if (!changes) throw notFound();
        return { ok: true };
      },
      { body: t.Object({ color: t.String({ pattern: "^#[0-9a-fA-F]{6}$" }) }) },
    )
    .post("/accounts/:id/refresh", async ({ user, params }) => {
      await refreshCalendars(services, accountOf(user.id, params.id));
      return { ok: true };
    })
    .delete("/accounts/:id", ({ user, params }) => {
      const account = accountOf(user.id, params.id);
      const ids = calendarsOf(user.id)
        .filter(({ accountId }) => accountId === account.id)
        .map(({ id }) => id);
      const feeds = db
        .query<{ config: string }, { userId: string }>(
          "SELECT config FROM feeds WHERE user_id = $userId",
        )
        .all({ userId: user.id })
        .map((feed) => JSON.parse(feed.config) as FeedConfig);
      const configs: (FeedConfig | RuleConfig)[] = [
        ...rulesOf(user.id).map((rule) => rule.config),
        ...feeds,
      ];
      const inUse = configs.find((item) =>
        [
          ...item.sources,
          ...("destinations" in item ? item.destinations : []),
        ].some((id) => ids.includes(id)),
      );
      if (inUse) {
        const names = new Map(
          calendarsOf(user.id).map((calendar) => [calendar.id, calendar.name]),
        );
        const list = (calendars: string[]) =>
          calendars.map((id) => names.get(id) ?? "?").join(", ");
        const name =
          inUse.name ||
          ("destinations" in inUse
            ? `${list(inUse.sources)} → ${list(inUse.destinations)}`
            : list(inUse.sources));
        throw new SyncError("failed", "accountInUse", { name });
      }
      // Deleting the account would lose track of events that still have to be deleted there.
      const copies = db
        .query<{ count: number }, { id: string }>(
          `
          SELECT count(*) AS count FROM copies JOIN calendars ON calendars.id = calendar_id
          WHERE account_id = $id`,
        )
        .get({ id: account.id });
      if (copies?.count)
        throw new SyncError("failed", "copiesLeft", { count: copies.count });
      db.query("DELETE FROM accounts WHERE id = $id").run({ id: account.id });
      return { ok: true };
    })

    .get("/rules", ({ user }) => {
      const lastRun = db.query<RunRow, { id: string }>(
        `SELECT ${RUN_COLUMNS} FROM runs WHERE rule_id = $id ORDER BY id DESC LIMIT 1`,
      );
      const copies = db.query<{ count: number }, { id: string }>(
        "SELECT count(*) AS count FROM copies WHERE rule_id = $id",
      );
      return rulesOf(user.id).map((rule) => {
        const run = lastRun.get({ id: rule.id });
        return {
          ...rule,
          copies: copies.get({ id: rule.id })?.count ?? 0,
          lastRun: run && toRun(run),
        };
      });
    })
    .post(
      "/rules",
      ({ user, body }) => {
        checkConfig(user.id, body);
        const id = crypto.randomUUID();
        db.query(
          "INSERT INTO rules (id, user_id, config, next_run_at) VALUES ($id, $userId, $config, 0)",
        ).run({
          id,
          userId: user.id,
          config: JSON.stringify(body),
        });
        return { id };
      },
      { body: RuleConfig },
    )
    .post(
      "/rules/preview",
      ({ user, body }) => {
        checkConfig(user.id, body);
        return preview(services, body, body.daysAhead);
      },
      { body: RuleConfig },
    )
    .put(
      "/rules/:id",
      ({ user, params, body }) => {
        checkRuleOwner(user.id, params.id);
        checkConfig(user.id, body);
        // A paused rule does not sync, but copies of calendars removed from it must still go.
        const { changes } = db
          .query(
            `
            UPDATE rules SET config = $config, failures = 0, next_run_at = 0, cleanup = $cleanup
            WHERE id = $id AND (cleanup IS NULL OR cleanup = 'removed')`,
          )
          .run({
            id: params.id,
            config: JSON.stringify(body),
            cleanup: body.enabled ? null : "removed",
          });
        if (!changes) throw new SyncError("failed", "ruleCleaning");
        return { ok: true };
      },
      { body: RuleConfig },
    )
    .post("/rules/:id/delete-copies", ({ user, params }) => {
      checkRuleOwner(user.id, params.id);
      synchronizer.startCleanup(params.id, "copies");
      return { ok: true };
    })
    /** Also deletes every event the rule copied, unless they are explicitly kept. */
    .delete(
      "/rules/:id",
      async ({ user, params, query }) => {
        checkRuleOwner(user.id, params.id);
        if (query.copies === "keep") await synchronizer.abandon(params.id);
        else synchronizer.startCleanup(params.id, "rule");
        return { ok: true };
      },
      { query: t.Object({ copies: t.Optional(t.Literal("keep")) }) },
    )
    .post(
      "/rules/:id/sync",
      ({ user, params, body }) => {
        checkRuleOwner(user.id, params.id);
        return synchronizer.sync(params.id, body);
      },
      {
        body: t.Object({
          confirmedDeletes: t.Optional(t.Integer({ minimum: 0 })),
        }),
      },
    )
    .use(feedRoutes(services, checkConfig))
    .use(transferRoutes(services, synchronizer))
    // shortcut: only the latest 200 runs are listed, add paging when people need older history.
    .get("/runs", ({ user }) =>
      db
        .query<RunRow, { userId: string }>(
          `
          SELECT ${RUN_COLUMNS} FROM runs
          WHERE rule_id IN (SELECT id FROM rules WHERE user_id = $userId) ORDER BY id DESC LIMIT 200`,
        )
        .all({ userId: user.id })
        .map(toRun),
    );

  return new Elysia()
    .onError(({ error, code, status }) => {
      if (error instanceof SyncError)
        return status(
          422,
          problemBody(error.problem.code, error.problem.params),
        );
      if (code === "VALIDATION" || code === "PARSE")
        return status(422, problemBody("badRequest"));
      if (code === "NOT_FOUND") return status(404, problemBody("notFound"));
      console.error(
        JSON.stringify({
          event: "request-error",
          type: errorType(error),
        }),
      );
      return status(500, problemBody("unexpected"));
    })
    .onRequest(({ request, status }) => {
      // Browsers always send the origin with a change, so other sites cannot act for a signed-in user.
      const changes = request.method !== "GET" && request.method !== "HEAD";
      if (changes && request.headers.get("origin") !== config.publicUrl)
        return status(403, problemBody("wrongOrigin"));
    })
    .get("/health", () => {
      db.query("SELECT 1").get();
      return { ok: true };
    })
    .use(authRoutes(services))
    .use(publicFeedRoute(services))
    .use(api);
}

/** Each serves the same page, which then opens the right panel. */
export const PAGE_PATHS = [
  "/",
  "/accounts",
  "/rules/:id",
  "/ical/:id",
  "/history",
  "/settings",
];

/** In development `page` is null, as scripts/dev.ts serves it with hot reloading. */
export function serve(
  app: { fetch: (request: Request) => Response | Promise<Response> },
  page: Bun.HTMLBundle | null,
  options: { port: number; idleTimeout?: number },
) {
  return Bun.serve({
    ...options,
    development: process.env.NODE_ENV !== "production",
    routes: page
      ? Object.fromEntries(PAGE_PATHS.map((path) => [path, page]))
      : {},
    fetch: (request) => app.fetch(request),
  });
}

/** For the type-safe client in the frontend. */
export type App = ReturnType<typeof createApp>;
