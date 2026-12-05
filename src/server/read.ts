import type { Problem } from "../problems.ts";
import { type Account, type Calendar, type Services } from "./accounts.ts";
import { eventCache } from "./cache.ts";
import { sha256 } from "./crypto.ts";
import { type CalendarEvent, type Connection, SyncError } from "./event.ts";
import { compileFilters, copyTitle } from "./filter.ts";
import type { FeedConfig, RuleConfig } from "./rule.ts";

const DAY = 86_400_000;
/** How much of the past rules and feeds include. */
export const DAYS_BACK = 30;

/** Identifies a source event in the database without storing anything about it. */
export const sourceKeyOf = (calendarId: string, event: CalendarEvent) =>
  sha256(`${calendarId} ${event.key}`);

export type Connect = (account: Account) => Promise<Connection>;

/** Opens each account at most once, and notes on the account whether it works. */
export function connections({ db }: Services, open: Connect) {
  const opened = new Map<string, Promise<Connection>>();
  const setProblem = db.query(
    "UPDATE accounts SET problem = $problem WHERE id = $id",
  );
  return {
    async use<T>(
      calendarId: string,
      action: (connection: Connection, calendar: Calendar) => Promise<T>,
    ): Promise<T> {
      const calendar = db
        .query<Calendar, { id: string }>(
          "SELECT id, account_id AS accountId, external_id AS externalId, name, writable FROM calendars WHERE id = $id",
        )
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
    sources.map((id) =>
      accounts.use(id, async (connection, calendar) =>
        (await connection.events(calendar.externalId, from, to)).map(
          (event) => ({ event, calendar }),
        ),
      ),
    ),
  );
  return lists.flat();
}

/** Google rejects fractions of seconds in its range filter, and both sides must use the same instant. */
export const currentSecond = () =>
  new Date(Math.floor(Date.now() / 1000) * 1000);
export const daysFrom = (date: Date, days: number) =>
  new Date(date.getTime() + days * DAY);

/**
 * Events of calendars from the cache, with the problems of their last reads.
 * A calendar that was never read completely gives no events, only its problem.
 */
async function cachedSources(
  services: Services,
  ids: string[],
  from: Date,
  to: Date,
) {
  const cache = eventCache(services);
  const findCalendar = services.db.query<Calendar, { id: string }>(
    "SELECT id, account_id AS accountId, external_id AS externalId, name, writable FROM calendars WHERE id = $id",
  );
  const problems: { calendarId: string; problem: Problem }[] = [];
  const incomplete: Problem[] = [];
  const lists = await Promise.all(
    ids.map(async (id) => {
      const calendar = findCalendar.get({ id });
      if (!calendar) {
        const problem: Problem = { code: "calendarMissing", params: {} };
        problems.push({ calendarId: id, problem });
        incomplete.push(problem);
        return [];
      }
      const { events, problem, complete } = await cache.read(id, from, to);
      if (problem) problems.push({ calendarId: id, problem });
      if (!complete && problem) incomplete.push(problem);
      return events.map((event) => ({ event, calendar }));
    }),
  );
  return { entries: lists.flat(), problems, incomplete };
}

/** The events a feed or rule would pass on, and those its filters leave out. */
export async function readEvents(
  services: Services,
  config: FeedConfig,
  days: { back: number; ahead: number },
) {
  const decide = compileFilters(config);
  const now = currentSecond();
  const { entries, incomplete } = await cachedSources(
    services,
    config.sources,
    daysFrom(now, -days.back),
    daysFrom(now, days.ahead),
  );
  // Never a partial result: a feed's subscribers would delete what is missing.
  const [problem] = incomplete;
  if (problem) throw new SyncError("failed", problem.code, problem.params);
  return entries
    .map(({ event, calendar }) => ({
      event,
      calendar,
      copyTitle: copyTitle(event, calendar.name, config.appearance.title),
      ...decide(event),
    }))
    .sort((a, b) => a.event.start.localeCompare(b.event.start));
}

export async function preview(
  services: Services,
  config: FeedConfig,
  daysAhead: number,
) {
  const entries = await readEvents(services, config, {
    back: DAYS_BACK,
    ahead: daysAhead,
  });
  return entries.map(({ event, calendar, ...decision }) => ({
    title: event.title,
    start: event.start,
    end: event.end,
    allDay: event.allDay,
    calendar: calendar.name,
    ...decision,
  }));
}

/**
 * All events for the calendar view, with what each rule does with them.
 * Unlike a sync, it shows what it can if a calendar cannot be read.
 */
export async function viewEvents(
  services: Services,
  calendarIds: string[],
  rules: { id: string; config: RuleConfig }[],
  from: Date,
  to: Date,
) {
  const { entries, problems } = await cachedSources(
    services,
    calendarIds,
    from,
    to,
  );
  const findCopy = services.db.query<
    { found: 1 },
    { ruleId: string; sourceKey: string }
  >(
    "SELECT 1 AS found FROM copies WHERE rule_id = $ruleId AND source_key = $sourceKey AND hash != ''",
  );
  const compiled = rules.map(({ id, config }) => ({
    id,
    sources: config.sources,
    decide: compileFilters(config),
  }));
  const events = entries.map(({ event, calendar }) => {
    const id = sourceKeyOf(calendar.id, event);
    return {
      ...event,
      id,
      calendarId: calendar.id,
      rules: compiled
        .filter(({ sources }) => sources.includes(calendar.id))
        .map((rule) => ({
          ruleId: rule.id,
          ...rule.decide(event),
          copied: findCopy.get({ ruleId: rule.id, sourceKey: id }) !== null,
        })),
    };
  });
  return { events, problems };
}
