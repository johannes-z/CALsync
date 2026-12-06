import type { Problem } from "../problems.ts";
import type { Calendar, Services } from "./accounts.ts";
import { eventCache } from "./cache.ts";
import { findCalendarSql } from "./connections.ts";
import { sha256 } from "./crypto.ts";
import { type CalendarEvent, SyncError } from "./event.ts";
import { compileFilters, copyTitle } from "./filter.ts";
import type { FeedConfig, RuleConfig } from "./rule.ts";

const DAY = 86_400_000;
/** How much of the past rules and feeds include. */
export const DAYS_BACK = 30;

/** Identifies a source event in the database without storing anything about it. */
export const sourceKeyOf = (calendarId: string, event: CalendarEvent) =>
  sha256(`${calendarId} ${event.key}`);

/** Google rejects fractions of seconds in its range filter, and both sides must use the same instant. */
export const currentSecond = () =>
  new Date(Math.floor(Date.now() / 1000) * 1000);
export const daysFrom = (date: Date, days: number) =>
  new Date(date.getTime() + days * DAY);

/** A calendar that was never read completely gives no events, only its problem. */
async function cachedSources(
  services: Services,
  ids: string[],
  from: Date,
  to: Date,
) {
  const cache = eventCache(services);
  const findCalendar = services.db.query<Calendar, { id: string }>(
    findCalendarSql,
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
      copyTitle: copyTitle(event, calendar, config.appearance.title),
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
    email: calendar.email,
    ...decision,
  }));
}

/** Unlike a sync, shows what it can if a calendar cannot be read. */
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
